"use client";

/**
 * Last-resort fallback when the root layout itself fails: no translations or styles are
 * guaranteed here, so the text is bilingual and styled inline.
 */
export default function GlobalError({ retry }: { error: Error; retry: () => void }) {
  return (
    <html lang="it">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: "2rem", maxWidth: "28rem" }}>
        <h1>
          Qualcosa è andato storto · <span lang="en">Something went wrong</span>
        </h1>
        <p>
          Riprova tra un minuto. · <span lang="en">Please try again in a minute.</span>
        </p>
        <button
          type="button"
          onClick={() => retry()}
          style={{ minHeight: "3rem", padding: "0 1rem", fontSize: "1rem" }}
        >
          Riprova · <span lang="en">Try again</span>
        </button>
      </body>
    </html>
  );
}
