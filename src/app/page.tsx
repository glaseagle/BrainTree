// This file is no longer used in the p5.js version of the app.
// It is kept to avoid build errors with the default Next.js setup.
export default function Home() {
  return (
    <main>
      <h1>Redirecting to the correct page...</h1>
      <script
        dangerouslySetInnerHTML={{
          __html: `
            if (typeof window !== 'undefined') {
              window.location.href = '/index.html';
            }
          `,
        }}
      />
    </main>
  );
}
