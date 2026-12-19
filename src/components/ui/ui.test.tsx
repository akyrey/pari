// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Button } from "./button";
import { TextField } from "./text-field";

afterEach(cleanup);

describe("Button", () => {
  it("renders a primary button by default with type=button", () => {
    render(<Button>Salva</Button>);
    const button = screen.getByRole("button", { name: "Salva" });
    expect(button.getAttribute("type")).toBe("button");
    expect(button.className).toContain("bg-brand-600");
  });

  it("supports secondary and danger variants and submit type", () => {
    render(
      <>
        <Button variant="secondary">A</Button>
        <Button variant="danger" type="submit">
          B
        </Button>
      </>,
    );
    expect(screen.getByRole("button", { name: "A" }).className).toContain("border");
    const danger = screen.getByRole("button", { name: "B" });
    expect(danger.className).toContain("text-owes");
    expect(danger.getAttribute("type")).toBe("submit");
  });
});

describe("TextField", () => {
  it("associates its label with the input", () => {
    render(<TextField label="Nome" name="name" />);
    expect(screen.getByLabelText("Nome").getAttribute("name")).toBe("name");
  });

  it("exposes hint and error text through aria-describedby and aria-invalid", () => {
    render(<TextField label="Peso" name="weight" hint="Numero di persone" error="Troppo alto" />);
    const input = screen.getByLabelText("Peso");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const describedBy = input.getAttribute("aria-describedby") ?? "";
    const texts = describedBy.split(" ").map((id) => document.getElementById(id)?.textContent);
    expect(texts).toEqual(["Numero di persone", "Troppo alto"]);
  });

  it("merges a caller-provided aria-describedby with its own ids", () => {
    render(
      <>
        <p id="extra">Extra</p>
        <TextField label="Nota" name="note" hint="Facoltativa" aria-describedby="extra" />
      </>,
    );
    const ids = screen.getByLabelText("Nota").getAttribute("aria-describedby")?.split(" ");
    expect(ids).toHaveLength(2);
    expect(ids).toContain("extra");
  });

  it("is not marked invalid without an error", () => {
    render(<TextField label="Titolo" name="title" />);
    expect(screen.getByLabelText("Titolo").getAttribute("aria-invalid")).toBeNull();
  });
});
