"use client";

import { useState, useRef, useEffect } from "react";
import Header from "@/components/Header";
import SoapDashboard, { SoapData } from "@/components/SoapDashboard";
import { Mic, Square, Camera, Loader2, AlertCircle, CheckCircle, Info } from "lucide-react";

export default function Atendimento() {
    const [sessionId] = useState(`session-${Date.now()}`);
    const [isRecording, setIsRecording] = useState(false);
    const [audioTranscript, setAudioTranscript] = useState("");
    const [imageBase64, setImageBase64] = useState("");
    const [soapData, setSoapData] = useState<SoapData | null>(null);
    const [mounted, setMounted] = useState(false);

    // Loaders de Status individuais
    const [isProcessingAudio, setIsProcessingAudio] = useState(false);
    const [isProcessingImage, setIsProcessingImage] = useState(false);
    const [isOrchestrating, setIsOrchestrating] = useState(false); // Cérebro

    const [errorMsg, setErrorMsg] = useState("");
    const [toastMsg, setToastMsg] = useState("");

    // Refs para Web API
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<BlobPart[]>([]);
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    // --- AUTO-SAVE (LocalStorage) ---
    useEffect(() => {
        const savedSoap = localStorage.getItem('synhealth_soap_draft');
        if (savedSoap) {
            try {
                setSoapData(JSON.parse(savedSoap));
            } catch (e) {
                console.warn("Rascunho SOAP inválido no LocalStorage");
            }
        }
    }, []);

    useEffect(() => {
        if (soapData) {
            localStorage.setItem('synhealth_soap_draft', JSON.stringify(soapData));
        }
    }, [soapData]);

    useEffect(() => {
        if (toastMsg) {
            const timer = setTimeout(() => setToastMsg(""), 3500);
            return () => clearTimeout(timer);
        }
    }, [toastMsg]);

    useEffect(() => {
        setMounted(true);
    }, []);

    // A verificação de montagem será feita antes do render principal, após todos os hooks

    // --- CÂMERA ---
    useEffect(() => {
        // Inicializar câmera se possível
        const startCamera = async () => {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                }
            } catch (err: unknown) {
                console.warn("Câmera não disponível:", err);
                setErrorMsg("Não foi possível acessar a câmera. Verifique as permissões.");
            }
        };
        startCamera();

        return () => {
            // Cleanup da câmera ao desmontar
            if (videoRef.current?.srcObject) {
                const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
                tracks.forEach(t => t.stop());
            }
        };
    }, []);

    // --- GRAVAÇÃO DE ÁUDIO ---
    const startRecording = async () => {
        setErrorMsg("");
        audioChunksRef.current = [];
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

            // Tentar usar o MIME type mais compatível possível, preferencialmente WEBM_OPUS para Chrome
            let mimeType = '';
            if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
                mimeType = 'audio/webm;codecs=opus';
            } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
                mimeType = 'audio/mp4';
            }

            const mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
            mediaRecorderRef.current = mediaRecorder;

            mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    audioChunksRef.current.push(event.data);
                }
            };

            mediaRecorder.onstop = async () => {
                const audioBlob = new Blob(audioChunksRef.current, { type: mediaRecorder.mimeType || 'audio/webm' });
                await processAudioSegment(audioBlob);
            };

            mediaRecorder.start();
            setIsRecording(true);
        } catch (err: unknown) {
            console.error("Erro ao acessar microfone:", err);
            setErrorMsg("Não foi possível acessar o microfone. Verifique as permissões de gravação HTTPS/SSL.");
        }
    };

    const stopRecording = () => {
        if (mediaRecorderRef.current && isRecording) {
            mediaRecorderRef.current.stop();
            setIsRecording(false);

            // Parar as tracks do microfone 
            const tracks = mediaRecorderRef.current.stream.getTracks();
            tracks.forEach(track => track.stop());
        }
    };

    // --- CHAMADA PARA API AUDIO (OUVIDO) ---
    const processAudioSegment = async (audioBlob: Blob) => {
        setIsProcessingAudio(true);
        setToastMsg("Áudio gravado com sucesso! Iniciando processamento IA...");
        try {
            // Converter Blob para Base64 para envio JSON na API Route
            const buffer = await audioBlob.arrayBuffer();
            const base64 = Buffer.from(buffer).toString('base64');

            const response = await fetch("/api/process-audio", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ audioBase64: base64 }),
            });

            if (!response.ok) throw new Error("Erro no processamento do áudio.");

            const data = await response.json();
            const transcript = data.transcript || "Transição vazia.";

            setAudioTranscript(prev => prev ? prev + "\n" + transcript : transcript);

            // Enviar para orquestrador (Cérebro)
            await invokeClinicalBrain(transcript, null);

        } catch (error: unknown) {
            console.error("Audio error:", error);
            setErrorMsg("Falha ao processar o áudio com o servidor STT.");
        } finally {
            setIsProcessingAudio(false);
        }
    };

    // --- CAPTURA E ANÁLISE DE IMAGEM (OLHO) ---
    const captureAndAnalyzeImage = async () => {
        if (!videoRef.current || !canvasRef.current) return;
        setIsProcessingImage(true);

        // Haptic Feedback (Vibration API)
        if (typeof window !== "undefined" && window.navigator && window.navigator.vibrate) {
            window.navigator.vibrate(50); // Feedback tátil curto
        }

        try {
            const context = canvasRef.current.getContext("2d");
            if (!context) return;

            // Define tamanho nativo do canvas para a imagem tirada
            canvasRef.current.width = videoRef.current.videoWidth;
            canvasRef.current.height = videoRef.current.videoHeight;
            context.drawImage(videoRef.current, 0, 0, canvasRef.current.width, canvasRef.current.height);

            const base64Image = canvasRef.current.toDataURL("image/jpeg");

            // Primeiro recorta a Imagem com o YOLO
            const response = await fetch("/api/process-image", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ imageBase64: base64Image }),
            });

            // Se for 404 significa que não achou ferida/lesão, seguimos mas avisamos
            if (response.status === 404) {
                setErrorMsg("YOLO não identificou lesões claras na foto, mas a enviaremos ao cérebro mesmo assim.");
                await invokeClinicalBrain(null, base64Image); // Envia a original apenas
                setIsProcessingImage(false);
                return;
            }

            if (!response.ok) throw new Error("Erro no processamento de Imagem (YOLO).");

            const data = await response.json();
            const croppedBase64 = data.croppedImage;

            setImageBase64(croppedBase64); // Mostra o recorte na tela se necessário

            // Haptic Feedback de Sucesso: Sinaliza ao médico que a foto pegou a mancha e foi processada
            if (typeof window !== "undefined" && window.navigator && window.navigator.vibrate) {
                window.navigator.vibrate([100]); // Vibração de confirmação
            }

            // Enviar Base64 da imagem Recortada para Orquestrador
            await invokeClinicalBrain(null, croppedBase64);

        } catch (error: unknown) {
            console.error("Image error:", error);
            setErrorMsg("Falha ao capturar/processar imagem da lesão.");
        } finally {
            setIsProcessingImage(false);
        }
    };

    // --- ORQUESTRADOR: CÉREBRO CLÍNICO ---
    const invokeClinicalBrain = async (newTranscript: string | null, newBase64Img: string | null) => {
        setIsOrchestrating(true);
        try {
            const response = await fetch("/api/clinical-brain", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    sessionId: sessionId,
                    audioTranscript: newTranscript,
                    imageBase64: newBase64Img
                }),
            });

            if (!response.ok) throw new Error("Falha ao orquestrar dados clínicos.");

            const data = await response.json();

            // Atualizar Dashboard SOAP com dados retornados (que agora pode ter Observacao_Clinica)
            if (data.soap_completo) {
                setSoapData({
                    subjetivo: data.soap_completo.Subjetivo,
                    objetivo: data.soap_completo.Objetivo,
                    avaliacao: data.soap_completo.Avaliacao + (data.soap_completo.Observacao_Clinica ? "\n\n**OBSERVAÇÃO CLÍNICA:** " + data.soap_completo.Observacao_Clinica : ""),
                    plano: data.soap_completo.Plano,
                    cid10: data.sugestao_cid10,
                });
            }

        } catch (error: unknown) {
            console.error("Brain error:", error);
            setErrorMsg("Erro ao consolidar prontuário na IA central.");
        } finally {
            setIsOrchestrating(false);
        }
    };

    // Helper p/ os botões e interface
    const isAnyActionLoading = isProcessingAudio || isProcessingImage || isOrchestrating;

    const handleUpdateSoap = (field: keyof SoapData, value: string) => {
        if (soapData) setSoapData({ ...soapData, [field]: value });
    };

    // Prevenção de Hydration Mismatch: renderiza loading server-side e componente real client-side
    if (!mounted) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50">
                <div className="p-8 text-slate-500 flex flex-col items-center gap-3">
                    <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
                    <p>Carregando interface médica...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen flex flex-col bg-slate-50 overflow-hidden">
            <Header />

            <main className="flex-1 w-full max-w-7xl mx-auto p-4 md:p-6 lg:p-8 flex flex-col h-[calc(100vh-64px)] overflow-y-auto relative">

                {/* Toast Notification */}
                {toastMsg && (
                    <div suppressHydrationWarning className="absolute top-4 left-1/2 -translate-x-1/2 z-50 bg-slate-800 text-white px-4 py-2.5 rounded-full shadow-xl flex items-center gap-2 animate-in fade-in slide-in-from-top-4 duration-300">
                        <Info className="w-4 h-4 text-sky-400" />
                        <span suppressHydrationWarning className="text-sm font-medium">{toastMsg}</span>
                    </div>
                )}

                {errorMsg && (
                    <div suppressHydrationWarning className="mb-4 p-3 bg-red-50 text-red-600 border border-red-200 rounded-lg flex items-center gap-2">
                        <AlertCircle className="w-5 h-5 flex-shrink-0" />
                        <span suppressHydrationWarning className="text-sm font-medium">{errorMsg}</span>
                    </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pb-4 flex-1">

                    {/* --- COLUNA ESQUERDA: CÂMERA E TRANSCRIÇÃO --- */}
                    <section className="flex flex-col gap-4">
                        {/* Bloco de Câmera/Análise Visual */}
                        <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 flex flex-col gap-3">
                            <h2 className="font-bold text-slate-800 flex items-center gap-2">
                                <span className="w-6 h-6 rounded bg-indigo-50 text-indigo-600 flex items-center justify-center text-xs">A</span>
                                Captura de Lesões (YOLO)
                            </h2>
                            <div className="relative bg-black rounded-lg overflow-hidden aspect-video flex-shrink-0">
                                <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                                <canvas ref={canvasRef} className="hidden" />
                            </div>

                            {/* Previsualização do Recorte Flutuante */}
                            {imageBase64 && (
                                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 md:top-auto md:bottom-24 md:left-auto md:right-8 md:translate-x-0 md:translate-y-0 p-1.5 bg-white/90 backdrop-blur-sm rounded-xl shadow-xl z-20 border border-white flex flex-col items-center animate-in fade-in zoom-in duration-300">
                                    <p className="text-[10px] text-slate-500 font-bold mb-1 uppercase tracking-wider flex items-center gap-1">
                                        <CheckCircle className="w-3 h-3 text-emerald-500" /> IA Detectou
                                    </p>
                                    <img src={imageBase64} alt="Recorte" className="w-24 h-24 md:w-32 md:h-32 object-cover rounded-lg border border-slate-100" />
                                </div>
                            )}

                            <button
                                onClick={captureAndAnalyzeImage}
                                disabled={isProcessingImage}
                                className="w-full py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl flex items-center justify-center gap-2 transition disabled:opacity-50"
                            >
                                {isProcessingImage ? <Loader2 className="w-5 h-5 animate-spin" /> : <Camera className="w-5 h-5" />}
                                Analisar Lesão
                            </button>
                        </div>

                        {/* Bloco de Gravação de Áudio */}
                        <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 flex-1 flex flex-col gap-3">
                            <h2 className="font-bold text-slate-800 flex items-center gap-2">
                                <span className="w-6 h-6 rounded bg-sky-50 text-sky-600 flex items-center justify-center text-xs">B</span>
                                Transcrição da Consulta
                            </h2>
                            <div suppressHydrationWarning className="flex-1 bg-slate-50 rounded-lg p-3 overflow-y-auto text-sm text-slate-600 whitespace-pre-wrap font-mono relative min-h-[150px]">
                                {audioTranscript || "Aguardando gravação..."}
                                {isProcessingAudio && (
                                    <div suppressHydrationWarning className="absolute bottom-2 right-2 text-xs flex items-center gap-1 text-sky-600 bg-sky-50 px-2 py-1 rounded-full border border-sky-100">
                                        <Loader2 className="w-3 h-3 animate-spin" /> STT...
                                    </div>
                                )}
                            </div>

                            <div className="flex items-center gap-3">
                                {isRecording && (
                                    <div className="flex items-center gap-2 px-3 py-1 bg-red-50 text-red-600 rounded-full border border-red-100 animate-pulse">
                                        <div className="w-2 h-2 rounded-full bg-red-500" />
                                        <span className="text-xs font-semibold tracking-widest uppercase">Gravando</span>
                                    </div>
                                )}

                                {isRecording ? (
                                    <button
                                        onClick={stopRecording}
                                        className="flex-1 py-3 bg-red-100 hover:bg-red-200 text-red-600 font-semibold rounded-xl flex items-center justify-center gap-2 transition"
                                    >
                                        <Square className="w-5 h-5 fill-current" />
                                        Parar e Processar
                                    </button>
                                ) : (
                                    <button
                                        onClick={startRecording}
                                        className="flex-1 py-3 bg-sky-100 hover:bg-sky-200 text-sky-700 font-semibold rounded-xl flex items-center justify-center gap-2 transition"
                                    >
                                        <Mic className="w-5 h-5" />
                                        Gravar Consulta
                                    </button>
                                )}
                            </div>
                        </div>
                    </section>

                    {/* --- COLUNA DIREITA: CÉREBRO (SOAP) --- */}
                    <section className="flex flex-col gap-4">
                        <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 flex flex-col h-full relative">
                            <h2 className="font-bold text-slate-800 flex items-center gap-2 mb-3">
                                <span className="w-6 h-6 rounded bg-emerald-50 text-emerald-600 flex items-center justify-center text-xs">C</span>
                                Prontuário Estruturado (Cérebro)
                            </h2>

                            {/* Loader Global de Orquestração */}
                            {isOrchestrating && (
                                <div className="absolute top-4 right-4 text-xs font-semibold flex items-center gap-2 text-amber-600 bg-amber-50 px-3 py-1.5 rounded-full border border-amber-200 z-10 shadow-sm">
                                    <Loader2 className="w-4 h-4 animate-spin" /> Cérebro analisando dados (Sincronizando)...
                                </div>
                            )}

                            <div className="flex-1 relative">
                                <SoapDashboard
                                    data={soapData}
                                    onUpdate={handleUpdateSoap}
                                    // Adicionamos a lógica visual extra para quando tudo estiver pensando
                                    isLoading={isAnyActionLoading}
                                />
                            </div>
                        </div>
                    </section>

                </div>
            </main>
        </div>
    );
}
