"use client";

import { useState, useRef, useEffect, useCallback } from 'react';
import Image from 'next/image';
// import { generateImageFromWebcamAndPrompt } from '@/ai/flows/generate-image-from-webcam-and-prompt'; // No longer needed
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { Camera, Image as ImageIcon, Loader2, RefreshCw, Wand2 } from 'lucide-react';
import { Label } from '../ui/label';

const VIDEO_WIDTH = 512;
const VIDEO_HEIGHT = 512;

export default function WebcamWonders() {
  const { toast } = useToast();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [prompt, setPrompt] = useState<string>("A beautiful fairy princess in an enchanted forest");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [transformedImage, setTransformedImage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isWebcamReady, setIsWebcamReady] = useState(false);

  const setupWebcam = useCallback(async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { width: VIDEO_WIDTH, height: VIDEO_HEIGHT, facingMode: "user" },
        audio: false,
      });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        videoRef.current.onloadedmetadata = () => {
          setIsWebcamReady(true);
        };
      }
    } catch (error) {
      console.error("Error accessing webcam:", error);
      toast({
        variant: "destructive",
        title: "Webcam Error",
        description: "Could not access webcam. Please grant permission and refresh.",
      });
    }
  }, [toast]);

  useEffect(() => {
    if (typeof window !== "undefined" && navigator.mediaDevices) {
        setupWebcam();
    }

    return () => {
      stream?.getTracks().forEach((track) => track.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSnapPicture = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d');
      if (context) {
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUri = canvas.toDataURL('image/jpeg');
        setCapturedImage(dataUri);
        setTransformedImage(null);
      }
    }
  };

  const handleRetake = () => {
    setCapturedImage(null);
    setTransformedImage(null);
  };

  const handleTransform = async () => {
    if (!capturedImage || !prompt) {
      toast({
        variant: "destructive",
        title: "Missing Information",
        description: "Please snap a picture and enter a prompt.",
      });
      return;
    }

    setIsLoading(true);
    setTransformedImage(null);

    const replicateProxy = "https://itp-ima-replicate-proxy.web.app/api/create_n_get";
    const authToken = ""; // As per the p5.js example

    const postData = {
      model: "google/nano-banana",
      input: {
        prompt: prompt,
        image_input: [capturedImage],
        output_format: "png",
      },
    };

    const options = {
      headers: {
        "Content-Type": `application/json`,
        'Authorization': `Bearer ${authToken}`,
      },
      method: "POST",
      body: JSON.stringify(postData),
    };

    try {
      const response = await fetch(replicateProxy, options);
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Proxy request failed with status ${response.status}: ${errorText}`);
      }
      const result = await response.json();

      if (result.output) {
        // The proxy returns a URL, but the p5 example uses loadImage, which suggests it might also handle data URIs.
        // Let's assume the output is a URL to the image that we can use directly.
        // If the proxy returns a data URI, this will also work.
        setTransformedImage(result.output);
      } else {
        throw new Error("The proxy did not return an image URL in the output.");
      }
    } catch (error) {
      console.error("Error transforming image via proxy:", error);
      toast({
        variant: "destructive",
        title: "Transformation Failed",
        description: "Something went wrong while generating the image using the proxy. Please try again.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="container mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      <div className="mb-8 text-center">
        <h1 className="text-4xl font-bold font-headline tracking-tight text-foreground sm:text-5xl">
          Webcam Wonders
        </h1>
        <p className="mt-3 max-w-2xl mx-auto text-lg text-muted-foreground">
          Transform your world with a snapshot and a spark of imagination.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 items-start">
        <div className="lg:col-span-3 space-y-8">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Camera className="text-primary" />
                Your Camera
              </CardTitle>
              <CardDescription>
                {capturedImage ? "Here's your snapshot. Ready to transform?" : "Position yourself in the frame and snap a picture."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="aspect-square w-full rounded-lg bg-muted overflow-hidden relative shadow-inner flex items-center justify-center">
                {capturedImage ? (
                  <Image src={capturedImage} alt="Captured from webcam" fill style={{ objectFit: "cover" }} />
                ) : (
                  <>
                    <video ref={videoRef} autoPlay playsInline muted className={`h-full w-full object-cover ${isWebcamReady ? 'opacity-100' : 'opacity-0'} transition-opacity`} />
                     {!isWebcamReady && <Loader2 className="h-8 w-8 animate-spin text-muted-foreground absolute" />}
                  </>
                )}
                 <canvas ref={canvasRef} className="hidden" />
              </div>
            </CardContent>
            <CardFooter className="flex justify-center">
              {capturedImage ? (
                <Button onClick={handleRetake} variant="outline">
                  <RefreshCw className="mr-2 h-4 w-4" />
                  Retake Picture
                </Button>
              ) : (
                <Button onClick={handleSnapPicture} disabled={!isWebcamReady}>
                  <Camera className="mr-2 h-4 w-4" />
                  Snap Picture
                </Button>
              )}
            </CardFooter>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wand2 className="text-primary" />
                Transformed Image
              </CardTitle>
              <CardDescription>
                The magic of AI brings your prompt to life.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="aspect-square w-full rounded-lg bg-muted overflow-hidden flex items-center justify-center shadow-inner relative">
                {isLoading ? (
                  <div className="flex flex-col items-center gap-4 text-muted-foreground">
                    <Loader2 className="h-12 w-12 animate-spin text-primary" />
                    <p>Creating your masterpiece...</p>
                  </div>
                ) : transformedImage ? (
                  <Image src={transformedImage} alt="Transformed by AI" fill style={{ objectFit: "cover" }} />
                ) : (
                  <div className="flex flex-col items-center gap-4 text-muted-foreground p-8 text-center">
                    <ImageIcon className="h-12 w-12" />
                    <p>Your generated image will appear here.</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-2 lg:sticky lg:top-8">
          <Card>
            <CardHeader>
              <CardTitle>Create Your Vision</CardTitle>
              <CardDescription>Describe the transformation you want to see.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="prompt-input" className="font-semibold">Your Prompt</Label>
                <Textarea
                  id="prompt-input"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="e.g., A watercolor painting, a futuristic cyborg, pop art style..."
                  rows={5}
                  className="resize-none"
                />
              </div>
              <Button
                onClick={handleTransform}
                disabled={isLoading || !capturedImage || !prompt}
                className="w-full text-lg py-6"
                size="lg"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Transforming...
                  </>
                ) : (
                  <>
                    <Wand2 className="mr-2 h-5 w-5" />
                    Transform Image
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

    