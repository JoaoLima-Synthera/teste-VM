"use client";

import { useState } from "react";
import { Mic, Send, Loader2 } from "lucide-react";

interface InputAreaProps {
    onProcess: (text: string) => void;
    isLoading: boolean;
}

export default function InputArea({ onProcess, isLoading }: InputAreaProps) {
    const [text, setText] = useState("");

    const handleSubmit = () => {
        if (text.trim().length === 0) return;
        onProcess(text);
    };

    return (
        <div className="flex flex-col h-full">
            <div className="flex-1 relative">
                <textarea
                    className="w-full h-full resize-none bg-transparent outline-none text-slate-700 placeholder:text-slate-400 p-2"
                    placeholder="Cole aqui o texto do Rupta Talk ou digite as notas da consulta..."
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    disabled={isLoading}
                />

                {/* Helper text overlay if empty */}
                {text.length === 0 && (
                    <div className="absolute top-1/3 left-0 right-0 text-center pointer-events-none px-4 opacity-50 flex flex-col items-center gap-2">
                        <Mic className="h-8 w-8 text-slate-400" />
                        <p className="text-sm">Aguardando transcrição</p>
                    </div>
                )}
            </div>

            <div className="pt-4 mt-auto border-t border-slate-100 pb-2">
                <button
                    onClick={handleSubmit}
                    disabled={isLoading || text.trim().length === 0}
                    className="w-full flex items-center justify-center gap-2 bg-primary hover:bg-sky-700 text-white rounded-xl py-3 px-4 font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                >
                    {isLoading ? (
                        <>
                            <Loader2 className="w-5 h-5 animate-spin" />
                            Processando via IA...
                        </>
                    ) : (
                        <>
                            <Send className="w-5 h-5" />
                            Gerar Prontuário SOAP
                        </>
                    )}
                </button>
            </div>
        </div>
    );
}
