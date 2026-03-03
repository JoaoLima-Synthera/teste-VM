import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";

// Classes alvo permitidas
const TARGET_CLASSES = ["lesion", "skin_issue", "wound"];

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { imageBase64 } = body;

        if (!imageBase64) {
            return NextResponse.json({ error: "Imagem Base64 não fornecida" }, { status: 400 });
        }

        // 1. Remover o prefixo do Base64, se houver (ex: data:image/jpeg;base64,)
        const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, "");
        const imageBuffer = Buffer.from(base64Data, "base64");

        // Obter dimensões da imagem original com sharp (necessário para validação do crop)
        const metadata = await sharp(imageBuffer).metadata();
        const imgWidth = metadata.width || 0;
        const imgHeight = metadata.height || 0;

        // --- INTEGRAÇÃO YOLO ---
        // Aqui seria a execução real da inferência usando onnxruntime-node
        // const MODEL_PATH = path.join(process.cwd(), "public", "models", "yolov8_weights.onnx");
        // const session = await ort.InferenceSession.create(MODEL_PATH);
        // ... preparação do tensor e inferência ...

        // Simulação do retorno de um modelo YOLO:
        const mockYoloDetections = [
            { classLabel: "normal_skin", confidence: 0.70, bbox: { x: 0, y: 0, width: 200, height: 200 } },
            { classLabel: "lesion", confidence: 0.95, bbox: { x: 50, y: 60, width: 120, height: 100 } },
            { classLabel: "wound", confidence: 0.88, bbox: { x: 100, y: 150, width: 80, height: 80 } }
        ];

        // 2. DETECÇÃO: Identificar nas classes 'lesion', 'skin_issue' ou 'wound'
        const filteredDetections = mockYoloDetections.filter(d => TARGET_CLASSES.includes(d.classLabel));

        if (filteredDetections.length === 0) {
            return NextResponse.json({ error: "Nenhuma lesão, problema de pele ou ferida detectada na imagem" }, { status: 404 });
        }

        // 3. Maior Confiança: Encontrar o objeto detectado com a maior probabilidade
        const bestDetection = filteredDetections.reduce((prev, current) => {
            return (prev.confidence > current.confidence) ? prev : current;
        });

        // 4. COORDENADAS (BBOX): Garantir que x, y, largura e altura não ultrapassem a imagem
        const cropX = Math.max(0, Math.floor(bestDetection.bbox.x));
        const cropY = Math.max(0, Math.floor(bestDetection.bbox.y));
        const cropWidth = Math.min(imgWidth - cropX, Math.floor(bestDetection.bbox.width));
        const cropHeight = Math.min(imgHeight - cropY, Math.floor(bestDetection.bbox.height));

        if (cropWidth <= 0 || cropHeight <= 0) {
            return NextResponse.json({ error: "Coordenadas de recorte (BBOX) inválidas" }, { status: 400 });
        }

        // 5. RECORTE (CROP): Usar biblioca `sharp` para recortar nas coordenadas exatas
        const croppedBuffer = await sharp(imageBuffer)
            .extract({ left: cropX, top: cropY, width: cropWidth, height: cropHeight })
            .toBuffer();

        // Extraindo formato ou usando jpeg como padrão
        const formatMatch = imageBase64.match(/^data:image\/(\w+);base64,/);
        const imageFormat = formatMatch ? formatMatch[1] : "jpeg";
        const croppedBase64 = `data:image/${imageFormat};base64,${croppedBuffer.toString("base64")}`;

        // 6. SAÍDA: retornar a imagem em base64 e um array com a probabilidade
        return NextResponse.json({
            croppedImage: croppedBase64,
            confidences: [bestDetection.confidence], // Array com a probabilidade de confiança da detecção
            details: {
                detectedClass: bestDetection.classLabel,
                bbox: { x: cropX, y: cropY, width: cropWidth, height: cropHeight }
            }
        });

    } catch (error: unknown) {
        console.error("Erro no processamento da imagem do YOLO:", error);
        return NextResponse.json(
            { error: "Erro ao processar imagem", details: error instanceof Error ? error.message : "Erro desconhecido" },
            { status: 500 }
        );
    }
}
