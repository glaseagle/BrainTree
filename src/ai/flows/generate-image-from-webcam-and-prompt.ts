// src/ai/flows/generate-image-from-webcam-and-prompt.ts
'use server';
/**
 * @fileOverview Generates an image based on a webcam capture and a text prompt.
 *
 * - generateImageFromWebcamAndPrompt - A function that takes a webcam image and a prompt, and returns a transformed image.
 * - GenerateImageFromWebcamAndPromptInput - The input type for the generateImageFromWebcamAndPrompt function.
 * - GenerateImageFromWebcamAndPromptOutput - The return type for the generateImageFromWebcamAndPrompt function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const GenerateImageFromWebcamAndPromptInputSchema = z.object({
  imageDataUri: z
    .string()
    .describe(
      "A photo captured from the webcam, as a data URI that must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
    ),
  prompt: z.string().describe('The text prompt to guide the image transformation.'),
});
export type GenerateImageFromWebcamAndPromptInput = z.infer<typeof GenerateImageFromWebcamAndPromptInputSchema>;

const GenerateImageFromWebcamAndPromptOutputSchema = z.object({
  transformedImage: z
    .string()
    .describe("The transformed image, as a data URI."),
});
export type GenerateImageFromWebcamAndPromptOutput = z.infer<typeof GenerateImageFromWebcamAndPromptOutputSchema>;

export async function generateImageFromWebcamAndPrompt(input: GenerateImageFromWebcamAndPromptInput): Promise<GenerateImageFromWebcamAndPromptOutput> {
  return generateImageFromWebcamAndPromptFlow(input);
}

const generateImageFromWebcamAndPromptPrompt = ai.definePrompt({
  name: 'generateImageFromWebcamAndPromptPrompt',
  input: {schema: GenerateImageFromWebcamAndPromptInputSchema},
  output: {schema: GenerateImageFromWebcamAndPromptOutputSchema},
  prompt: `Transform the given image based on the following prompt:\n\nPrompt: {{{prompt}}}\n\nImage: {{media url=imageDataUri}}\n\nReturn the transformed image as a data URI.
`,
});

const generateImageFromWebcamAndPromptFlow = ai.defineFlow(
  {
    name: 'generateImageFromWebcamAndPromptFlow',
    inputSchema: GenerateImageFromWebcamAndPromptInputSchema,
    outputSchema: GenerateImageFromWebcamAndPromptOutputSchema,
  },
  async input => {
    const {media} = await ai.generate({
      model: 'googleai/gemini-2.5-flash-image-preview',
      prompt: [
        {media: {url: input.imageDataUri}},
        {text: input.prompt},
      ],
      config: {
        responseModalities: ['TEXT', 'IMAGE'],
      },
    });

    return {transformedImage: media!.url};
  }
);
