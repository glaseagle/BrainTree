export function generateVariant({ base64, prompt }) {
    return new Promise(async (resolve, reject) => {
        const replicateProxy = "https://itp-ima-replicate-proxy.web.app/api/create_n_get";
        const authToken = "";

        const postData = {
            model: "google/nano-banana",
            input: {
                prompt: prompt,
                image_input: [base64],
                output_format: "png",
            },
        };

        const options = {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                'Authorization': `Bearer ${authToken}`,
            },
            body: JSON.stringify(postData),
        };
        
        try {
            // Basic retry logic
            let response;
            for (let i = 0; i < 3; i++) {
                response = await fetch(replicateProxy, options);
                if (response.ok) {
                    break;
                }
                if (response.status === 429 || response.status >= 500) {
                    console.warn(`Request failed with status ${response.status}, retrying in ${2 ** i}s...`);
                    await new Promise(res => setTimeout(res, (2 ** i) * 1000));
                } else {
                    break;
                }
            }

            if (!response.ok) {
                throw new Error(`Proxy request failed with status ${response.status}`);
            }

            const result = await response.json();
            
            if (result.output) {
                // p5.loadImage needs a global p5 instance, which we don't have here.
                // So we create a temporary one to load the image.
                new p5(p => {
                    p.setup = () => {
                      p.noCanvas();
                      p.loadImage(result.output, 
                        img => resolve(img),
                        err => reject(err)
                      );
                    }
                });
            } else {
                reject(new Error("Proxy did not return an image."));
            }
        } catch (error) {
            reject(error);
        }
    });
}
