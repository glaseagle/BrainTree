# **App Name**: Webcam Wonders

## Core Features:

- Image Capture: Capture an image from the user's webcam feed. Provides users with a live view from their webcam and allows them to snap a picture to be used as the input for the image generation AI.
- Prompt Input: Allow users to enter a text prompt describing the desired image. It captures user input for prompts which guide the image-to-image generation process.
- Image Transformation: Use the Replicate proxy to send the captured image and text prompt to the google/nano-banana model for image transformation, acting as a tool. It interacts with an external AI model to generate a new image based on the user's captured image and text prompt.
- Image Display: Display the transformed image to the user, creating visual feedback that showcases the results of the AI model, giving users the opportunity to review, use, and enjoy the AI-altered images..

## Style Guidelines:

- Primary color: Soft lavender (#D0B4DE) to create a calming and creative atmosphere.
- Background color: Very light gray (#F0F0F0) to provide a clean and unobtrusive backdrop.
- Accent color: Pale rose (#F4B4C4) to highlight interactive elements and call-to-action buttons.
- Font: 'PT Sans', a sans-serif font. It will be used for both body and headings due to its versatility.
- The video preview will take the left-most part of the screen with a square aspect ratio. Input box will appear above and to the right, and action buttons will appear beneath. Transformed image will appear beneath video preview in a similarly sized container.