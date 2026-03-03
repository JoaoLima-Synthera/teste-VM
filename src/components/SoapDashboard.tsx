"use client";

import { useState, useEffect } from "react";
import { Copy, CheckCircle2 } from "lucide-react";

export interface SoapData {
    subjetivo?: string;
    objetivo?: string;
    avaliacao?: string;
    plano?: string;
    cid10?: string;
}

interface SoapDashboardProps {
    data: SoapData | null;
    onUpdate: (field: keyof SoapData, value: string) => void;
    isLoading?: boolean;
}

export default function SoapDashboard({ data, onUpdate, isLoading = false }: SoapDashboardProps) {
    const [copied, setCopied] = useState(false);

    // Auto-hide the copied success state
    useEffect(() => {
        if (copied) {
            const timeout = setTimeout(() => setCopied(false), 2000);
            return () => clearTimeout(timeout);
        }
    }, [copied]);

    const handleCopy = () => {
        if (!data) return;
        const compiledText = `SUBJETIVO:\n${data.subjetivo || "..."}\n\nOBJETIVO:\n${data.objetivo || "..."}\n\nAVALIAÇÃO:\n${data.avaliacao || "..."}\n${data.cid10 ? `CID-10: ${data.cid10}\n` : ""}\nPLANO:\n${data.plano || "..."}`;

        navigator.clipboard.writeText(compiledText).then(() => {
            setCopied(true);
        });
    };

    if (!data && !isLoading) {
        return (
            <div className="w-full h-full flex flex-col items-center justify-center text-muted-foreground gap-4">
                <div className="p-4 bg-slate-50 rounded-full">
                    <svg
                        className="w-12 h-12 text-slate-300"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                    >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                </div>
                <p>Aguardando o processamento do diálogo...</p>
            </div>
        );
    }

    const sections: { key: keyof SoapData; title: string; color: string }[] = [
        { key: "subjetivo", title: "S - Subjetivo", color: "text-blue-600 bg-blue-50 border-blue-100" },
        { key: "objetivo", title: "O - Objetivo", color: "text-emerald-600 bg-emerald-50 border-emerald-100" },
        { key: "avaliacao", title: "A - Avaliação", color: "text-purple-600 bg-purple-50 border-purple-100" },
        { key: "plano", title: "P - Plano", color: "text-amber-600 bg-amber-50 border-amber-100" },
    ];

    return (
        <div className="flex flex-col h-full bg-white relative">
            <div className="flex-1 overflow-y-auto pr-2 space-y-4 pb-16 custom-scrollbar">
                {sections.map(({ key, title, color }) => (
                    <div key={key} className="flex flex-col gap-2">
                        <div className={`px-3 py-1.5 rounded-md inline-flex items-center w-fit border ${color}`}>
                            <span className="font-semibold text-sm">{title}</span>
                        </div>

                        {(key === "avaliacao" && data?.cid10) && (
                            <div className="text-xs font-semibold px-2 py-1 bg-slate-100 w-fit rounded text-slate-600 mb-1">
                                📌 CID-10 Sugerido: {data.cid10}
                            </div>
                        )}

                        <div className="relative">
                            <textarea
                                value={data?.[key] || ""}
                                onChange={(e) => onUpdate(key, e.target.value)}
                                disabled={isLoading && !data}
                                className={`w-full min-h-[100px] p-3 text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-y ${isLoading && !data ? "opacity-50" : ""}`}
                            />
                            {isLoading && (
                                <div className="absolute inset-0 flex items-center justify-center bg-white/50 rounded-lg pointer-events-none">
                                    <div className="flex space-x-2">
                                        <div className="w-2 h-2 bg-primary/60 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                                        <div className="w-2 h-2 bg-primary/60 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                                        <div className="w-2 h-2 bg-primary/60 rounded-full animate-bounce"></div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                ))}
            </div>

            <div className="absolute bottom-0 left-0 right-0 pt-4 pb-2 bg-gradient-to-t from-white via-white to-transparent flex justify-end">
                <button
                    onClick={handleCopy}
                    className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-medium transition-all shadow-sm ${copied
                        ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                        : "bg-slate-900 text-white hover:bg-slate-800"
                        }`}
                >
                    {copied ? (
                        <>
                            <CheckCircle2 className="w-5 h-5" />
                            Copiado com sucesso!
                        </>
                    ) : (
                        <>
                            <Copy className="w-5 h-5" />
                            Copiar Tudo
                        </>
                    )}
                </button>
            </div>
        </div>
    );
}
