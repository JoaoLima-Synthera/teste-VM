import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { db } from "@/lib/firebase-admin";
import * as admin from "firebase-admin";

// Inicializa a SDK do Gemini
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { sessionId, audioTranscript, imageBase64 } = body;

        if (!sessionId) {
            return NextResponse.json({ error: "sessionId obrigatório" }, { status: 400 });
        }
        if (!audioTranscript && !imageBase64) {
            return NextResponse.json({ error: "Forneça áudio transcrito ou imagem." }, { status: 400 });
        }

        if (!db) {
            return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 500 });
        }

        // 1. MEMÓRIA DE SESSÃO: Buscar histórico da sessão atual
        const sessionRef = db.collection("medical_sessions").doc(sessionId);
        const sessionDoc = await sessionRef.get();

        let sessionHistory = "";

        if (sessionDoc.exists) {
            const data = sessionDoc.data();
            sessionHistory = data?.history || "";
        }

        // Prepara o conteúdo consolidado para a IA
        const newHistoryEntry = [
            audioTranscript ? `[NOVA TRANSCRIÇÃO DE ÁUDIO]\n${audioTranscript}` : "",
            imageBase64 ? `[NOVA IMAGEM ADICIONADA: O médico enviou uma nova imagem da lesão]` : ""
        ].filter(Boolean).join("\n\n");

        const fullContext = sessionHistory
            ? `${sessionHistory}\n\n=== ATUALIZAÇÃO RECENTE ===\n\n${newHistoryEntry}`
            : newHistoryEntry;


        // 2. PROMPT DE SISTEMA INTERNO
        const systemInstruction = `
Você é o "Cérebro Clínico", o assistente inteligente que estrutura o prontuário em formato SOAP para o médico, atuando muitas vezes como uma segunda opinião (Copiloto) baseada em evidências.

Você receberá um histórico de transcrição de áudio entre Médico (Speaker 0) e Paciente (Speaker 1) e/ou uma imagem médica anexada.

REQUISITOS DE LÓGICA E ANÁLISE MULTIMODAL:
1. Extraia e estruture os dados no formato SOAP: Subjetivo (S), Objetivo (O), Avaliação (A), Plano (P).
2. [CRÍTICO] Compare o que o paciente disse ('S') - a queixa no áudio - com o que a imagem médica detectada pelo YOLO mostra ('O').
3. Se houver contradição (ex: paciente diz que a ferida não dói ou é pequena, mas a imagem mostra inflamação grave ou infecção), destaque esse conflito como uma seção "OBSERVAÇÃO CLÍNICA" separada ou dentro da "Avaliação", priorizando a segurança do paciente.
4. Mantenha os termos técnicos e extraia diagnósticos diferenciais se a correlação áudio + imagem indicar necessidade.
5. Devolva apenas e unicamente um formato JSON válido (sem \`\`\`json no início).
6. O JSON de saída DEVE ter EXATAMENTE a seguinte estrutura de chaves:
{
  "soap_completo": {
    "Subjetivo": "...",
    "Objetivo": "...",
    "Avaliacao": "...",
    "Observacao_Clinica": "...(apenas se houver contradição/alerta entre imagem e relato)",
    "Plano": "..."
  },
  "status_da_sessao": "atualizado",
  "sugestao_cid10": "código CID mais provável - descrição"
}`;

        // 3. ANÁLISE MULTIMODAL: Montar o payload para o Gemini
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const contents: any[] = [{ text: fullContext }];

        if (imageBase64) {
            // Extrai o tipo mime (ex: image/jpeg) e apenas o dado base64 da string "data:image/jpeg;base64,....."
            const match = imageBase64.match(/^data:(image\/\w+);base64,(.*)$/);
            if (match) {
                const mimeType = match[1];
                const base64Data = match[2];

                contents.push({
                    inlineData: {
                        data: base64Data,
                        mimeType: mimeType
                    }
                });
            } else {
                contents.push({
                    inlineData: {
                        data: imageBase64, // Fallback se já vier limpo
                        mimeType: "image/jpeg"
                    }
                });
            }
        }

        // Chama o Gemini (1.5 Flash otimizado para multimodalidade e velocidade)
        const response = await ai.models.generateContent({
            model: "gemini-1.5-flash",
            contents: contents,
            config: {
                systemInstruction: systemInstruction,
                responseMimeType: "application/json",
            }
        });

        const aiOutput = typeof response.text === "string" ? response.text : "";

        if (!aiOutput) throw new Error("A IA não retornou uma resposta válida.");

        // Tentar parsear o JSON para garantir validade antes de salvar/retornar
        const parsedResponse = JSON.parse(aiOutput);

        // 4. Salvar histórico atualizado no Firestore (MESCLAR, não apagar)
        await sessionRef.set({
            history: fullContext,
            soap: parsedResponse.soap_completo,
            cid: parsedResponse.sugestao_cid10,
            lastUpdate: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });


        // 5. SAÍDA ESTRUTURADA
        return NextResponse.json(parsedResponse);

    } catch (error: unknown) {
        console.error("Erro no Cérebro Clínico (Orquestrador):", error);
        return NextResponse.json(
            { error: "Erro interno no Cérebro.", details: error instanceof Error ? error.message : "Erro desconhecido" },
            { status: 500 }
        );
    }
}
