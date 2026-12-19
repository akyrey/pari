"use client";

/**
 * Last-resort fallback when the root layout itself fails: no translations or styles are
 * guaranteed here, so the text is bilingual and styled inline.
 */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="it">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: "2rem", maxWidth: "28rem" }}>
        <h1>Qualcosa è andato storto · Something went wrong</h1>
        <p>Riprova tra un minuto. · Please try again in a minute.</p>
        <button
          type="button"
          onClick={reset}
          style={{ minHeight: "3rem", padding: "0 1rem", fontSize: "1rem" }}
        >
          Riprova · Try again
        </button>
      </body>
    </html>
  );
}
