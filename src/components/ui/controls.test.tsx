// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AmountInput } from "./amount-input";
import { Card } from "./card";
import { Chips } from "./chips";
import { ReceiptIcon } from "./icons";
import { Segmented } from "./segmented";
import { Sheet } from "./sheet";

afterEach(cleanup);

describe("Chips", () => {
  const options = [
    { id: "a", label: "Rossi" },
    { id: "b", label: "Bianchi" },
    { id: "c", label: "Verdi" },
  ];

  it("toggles selection and keeps option order", () => {
    const onChange = vi.fn();
    render(<Chips label="Chi" options={options} selected={["c"]} onChange={onChange} />);
    expect(screen.getByRole("button", { name: /Verdi/ }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Rossi" }));
    expect(onChange).toHaveBeenCalledWith(["a", "c"]);
    fireEvent.click(screen.getByRole("button", { name: /Verdi/ }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it("supports a small size", () => {
    render(
      <Chips label="Chi" size="sm" options={options} selected={[]} onChange={() => undefined} />,
    );
    expect(screen.getByRole("button", { name: "Rossi" }).className).toContain("text-xs");
  });
});

describe("Segmented", () => {
  it("exposes a radio group and reports changes", () => {
    const onChange = vi.fn();
    render(
      <Segmented
        label="Modo"
        value="a"
        options={[
          { value: "a", label: "Uno" },
          { value: "b", label: "Due" },
        ]}
        onChange={onChange}
      />,
    );
    expect(screen.getByRole("radio", { name: "Uno" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Due" }));
    expect(onChange).toHaveBeenCalledWith("b");
  });
});

describe("Segmented keyboard", () => {
  it("has a single tab stop and moves selection with arrow keys", () => {
    const onChange = vi.fn();
    render(
      <Segmented
        label="Modo"
        value="b"
        options={[
          { value: "a", label: "Uno" },
          { value: "b", label: "Due" },
          { value: "c", label: "Tre" },
        ]}
        onChange={onChange}
      />,
    );
    const radios = screen.getAllByRole("radio");
    expect(radios.map((r) => r.tabIndex)).toEqual([-1, 0, -1]);
    fireEvent.keyDown(radios[1]!, { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("c");
    fireEvent.keyDown(radios[1]!, { key: "ArrowLeft" });
    expect(onChange).toHaveBeenLastCalledWith("a");
    fireEvent.keyDown(radios[0]!, { key: "ArrowLeft" });
    expect(onChange).toHaveBeenLastCalledWith("c");
  });
});

describe("AmountInput", () => {
  it("is labelled, uses the decimal keypad and reports errors", () => {
    const onChange = vi.fn();
    render(
      <AmountInput label="Totale" value="" onChange={onChange} error="Importo non valido" large />,
    );
    const input = screen.getByLabelText("Totale");
    expect(input.getAttribute("inputmode")).toBe("decimal");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(input, { target: { value: "12,5" } });
    expect(onChange).toHaveBeenCalledWith("12,5");
    expect(screen.getByRole("alert").textContent).toBe("Importo non valido");
  });

  it("can visually hide its label", () => {
    render(<AmountInput label="Quota" hideLabel value="1" onChange={() => undefined} />);
    expect(screen.getByText("Quota").className).toContain("sr-only");
  });
});

describe("Sheet", () => {
  it("opens as a modal dialog and closes through its button", () => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.removeAttribute("open");
    };
    const onClose = vi.fn();
    const { rerender } = render(
      <Sheet open title="Chi sei?" onClose={onClose} closeLabel="Chiudi">
        <p>contenuto</p>
      </Sheet>,
    );
    expect(screen.getByRole("dialog", { name: "Chi sei?" }).hasAttribute("open")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Chiudi" }));
    expect(onClose).toHaveBeenCalled();
    rerender(
      <Sheet open={false} title="Chi sei?" onClose={onClose} closeLabel="Chiudi">
        <p>contenuto</p>
      </Sheet>,
    );
    expect(screen.getByRole("dialog", { hidden: true }).hasAttribute("open")).toBe(false);
  });

  it("hides the close button when not dismissible", () => {
    render(
      <Sheet
        open
        title="Obbligatorio"
        onClose={() => undefined}
        closeLabel="Chiudi"
        dismissible={false}
      >
        <p>x</p>
      </Sheet>,
    );
    expect(screen.queryByRole("button", { name: "Chiudi" })).toBeNull();
  });
});

describe("Card and icons", () => {
  it("render decorative markup", () => {
    const { container } = render(
      <Card>
        <ReceiptIcon size={30} />
      </Card>,
    );
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("width")).toBe("30");
  });
});
