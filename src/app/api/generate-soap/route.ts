import { NextResponse } from 'next/server';
import { GoogleGenAI, Type, Schema } from '@google/genai';
import { db } from '@/lib/firebase-admin';

const ai = new GoogleGenAI({
    // Usa a chave do .env se existir, ou uma chave falsa apenas para permitir o npm run build
    apiKey: process.env.GEMINI_API_KEY || "DUMMY_KEY_JUST_FOR_BUILD"
});

const SYSTEM_INSTRUCTION = "Você é um assistente médico especialista em semiologia. Receba o texto bruto da conversa e retorne um objeto JSON estruturado com as chaves: subjetivo, objetivo, avaliacao, plano e cid10. Use terminologia clínica formal. Ignore conversas informais irrelevantes.";

const responseSchema: Schema = {
    type: Type.OBJECT,
    properties: {
        subjetivo: { type: Type.STRING, description: "Sintomas, histórico e queixas (Subjetivo)" },
        objetivo: { type: Type.STRING, description: "Sinais ditados pelo médico como PA, peso, resultados de exames preliminares (Objetivo)" },
        avaliacao: { type: Type.STRING, description: "Hipóteses diagnósticas e conclusões (Avaliação)" },
        plano: { type: Type.STRING, description: "Conduta, exames solicitados e medicamentos (Plano)" },
        cid10: { type: Type.STRING, description: "Sugestão de CID-10 mais apropriada" }
    },
    required: ["subjetivo", "objetivo", "avaliacao", "plano", "cid10"]
};

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const { text } = body;

        if (!text || typeof text !== 'string') {
            return NextResponse.json({ error: 'Texto inválido ou ausente.' }, { status: 400 });
        }

        // Check if API key exists
        if (!process.env.GEMINI_API_KEY) {
            return NextResponse.json({
                error: 'A chave da API do Gemini não está configurada no servidor.'
            }, { status: 500 });
        }

        console.log("Chamando Gemini API...");

        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: text,
            config: {
                systemInstruction: SYSTEM_INSTRUCTION,
                responseMimeType: 'application/json',
                responseSchema: responseSchema,
                temperature: 0.2,
                topP: 0.8,
                topK: 40,
                maxOutputTokens: 1024,
            }
        });

        const resultText = response.text;
        if (!resultText) {
            throw new Error("Resposta vazia da IA.");
        }

        const parsedData = JSON.parse(resultText);

        // Salvar no Firebase Firestore (Opcional/Temporário)
        if (db) {
            try {
                await db.collection('historico_prontuarios').add({
                    textoOriginal: text,
                    soap: parsedData,
                    createdAt: new Date(),
                });
                console.log("Prontuário salvo no Firestore.");
            } catch (dbErr) {
                console.error("Erro ao salvar no Firestore:", dbErr);
                // Continue executando mesmo se o DB falhar
            }
        }

        return NextResponse.json(parsedData);
    } catch (error: unknown) {
        console.error("Erro na API generate-soap:", error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Erro interno ao processar a transcrição.' },
            { status: 500 }
        );
    }
}
