
import { GoogleGenAI, Type } from "@google/genai";

// Assume API_KEY is set in the environment
const API_KEY = process.env.API_KEY;
if (!API_KEY) {
    // In a real app, you'd want to handle this more gracefully.
    // For this environment, we assume it's always available.
    console.warn("API_KEY environment variable not set.");
}

const ai = new GoogleGenAI({ apiKey: API_KEY });

const macAddressSchema = {
  type: Type.OBJECT,
  properties: {
    mac_addresses: {
      type: Type.ARRAY,
      description: "A list of all MAC addresses found in the image.",
      items: {
        type: Type.STRING,
        description: "A single MAC address.",
      },
    },
  },
  required: ['mac_addresses'],
};

export async function detectMacAddresses(base64ImageData: string): Promise<string[]> {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'image/jpeg',
              data: base64ImageData,
            },
          },
          {
            text: 'Analyze this image and extract all MAC addresses. A MAC address is a 12-digit hexadecimal number, often grouped in pairs separated by colons, hyphens, or periods. Return the response in the specified JSON format. If no MAC addresses are found, return an empty array for "mac_addresses".',
          },
        ],
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: macAddressSchema,
      },
    });

    const jsonString = response.text.trim();
    const result = JSON.parse(jsonString);
    
    // Validate the result format
    if (result && Array.isArray(result.mac_addresses)) {
      return result.mac_addresses;
    } else {
      console.warn("Gemini response was not in the expected format:", result);
      return [];
    }

  } catch (error) {
    console.error("Error calling Gemini API:", error);
    // Re-throw the error to be handled by the calling function
    throw new Error("Failed to detect MAC addresses with Gemini API.");
  }
}
