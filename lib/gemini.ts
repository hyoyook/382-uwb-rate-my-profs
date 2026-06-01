// lib/gemini.ts
import { GoogleGenerativeAI } from "@google/generative-ai";

let _flashModel: ReturnType<GoogleGenerativeAI["getGenerativeModel"]> | null = null;

export function getFlashModel() {
    if (!process.env.GEMINI_API_KEY) {
        throw new Error("Missing GEMINI_API_KEY environment variable.");
    }
    if (!_flashModel) {
        const gemini = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        _flashModel = gemini.getGenerativeModel({ model: "gemini-2.5-flash" });
    }
    return _flashModel;
}
