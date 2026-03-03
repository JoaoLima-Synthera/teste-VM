import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

// Inicializa o SDK do Gemini (usando a GEMINI_API_KEY)
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { audioBase64 } = body;

        if (!audioBase64) {
            return NextResponse.json({ error: "Áudio base64 não fornecido" }, { status: 400 });
        }

        // Configuração do modelo Otimizado para Audio/Multimodal (Gemini 1.5 Flash ou Pro)
        const model = "gemini-1.5-flash";

        const prompt = `
            Ouça o seguinte áudio de uma consulta médica.
            Faça a transcrição completa do diálogo em Português do Brasil.
            
            REGRAS CRÍTICAS DE TRANSCRIÇÃO:
            1. Ative a 'Diarização de Locutores' para 2 pessoas.
            2. Identifique e rotule quem fala estritamente como '**Speaker 0 (Médico)**:' e '**Speaker 1 (Paciente)**:'.
            3. O objetivo é transformar o áudio da consulta em um diálogo estruturado.
            4. Mantenha termos médicos técnicos como 'prescrição', 'sintomas' e 'CID' e nomes de remédios exatamente como ditos.
            5. Não faça resumos, preserve o diálogo original linha a linha.
        `;

        // O Gemini SDK mais recente espera o formato base64 no "inlineData"
        // O mimetype real que o frontend envia depende do browser (webm/mp4/ogg)
        // Por padrão, áudios capturados via MediaRecorder da Web API funcionam com audio/webm ou audio/mp4.
        const response = await ai.models.generateContent({
            model: model,
            contents: [
                {
                    role: "user",
                    parts: [
                        { text: prompt },
                        {
                            inlineData: {
                                // Forçamos que é um webm_opus caso seja chrome, caso contrário o gemini tenta inferir
                                mimeType: "audio/webm",
                                data: audioBase64
                            }
                        }
                    ]
                }
            ],
            config: {
                // Configuração básica, deixe o Gemini focar no audio
                temperature: 0.1,
            }
        });

        const transcript = response.text || "Não foi possível transcrever o áudio.";

        return NextResponse.json({ transcript: transcript });
    } catch (error: unknown) {
        console.error("Erro no processamento de áudio via Gemini:", error);
        return NextResponse.json(
            { error: "Erro ao processar áudio", details: error instanceof Error ? error.message : "Erro desconhecido" },
            { status: 500 }
        );
    }
}
