import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { cleanup, fireEvent, render, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { GenreGenie } from "@/components/GenreGenie";
import { ErrorComponent, NotFoundComponent } from "@/routes/__root";

const page = () => within(document.body);

beforeAll(() => {
  if (typeof HTMLCanvasElement !== "undefined") {
    const noop = () => {};
    const fakeContext = new Proxy(
      {},
      {
        get: () => noop,
      },
    );
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      configurable: true,
      value: () => fakeContext,
    });
  }
});

afterEach(() => {
  cleanup();
});

async function startDescriptorSession() {
  render(<GenreGenie />);
  const startButton = await page().findByRole("button", { name: /Find Genre/i });
  fireEvent.click(startButton);
}

describe("GenreGenie accessibility", () => {
  it("renders sibling banner, main, and contentinfo landmarks without nesting", () => {
    render(<GenreGenie />);

    const banner = page().getByRole("banner");
    const main = page().getByRole("main");
    const contentinfo = page().getByRole("contentinfo");

    expect(banner.tagName).toBe("HEADER");
    expect(main.tagName).toBe("MAIN");
    expect(contentinfo.tagName).toBe("FOOTER");

    expect(main.contains(banner)).toBe(false);
    expect(main.contains(contentinfo)).toBe(false);
    expect(banner.parentElement).toBe(main.parentElement);
    expect(contentinfo.parentElement).toBe(main.parentElement);
  });

  it("associates a label with the genre search input and exposes an accessible clear button", () => {
    render(<GenreGenie />);

    const searchInput = page().getByLabelText(/Search genres, subgenres, and aliases/i);
    expect(searchInput.tagName).toBe("INPUT");

    fireEvent.change(searchInput, { target: { value: "techno" } });
    expect((searchInput as HTMLInputElement).value).toBe("techno");

    const clearButton = page().getByRole("button", { name: "Clear genre search" });
    expect(clearButton.getAttribute("type")).toBe("button");
    const svg = clearButton.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");

    fireEvent.click(clearButton);
    expect((searchInput as HTMLInputElement).value).toBe("");
  });

  it("uses ToggleGroup for mode switches and prevents empty deselection", () => {
    render(<GenreGenie />);

    const modeGroup = page().getByRole("radiogroup", { name: /Identification engine mode/i });
    const descriptorBtn = within(modeGroup).getByRole("radio", { name: /Sensory Descriptors/i });
    const standardBtn = within(modeGroup).getByRole("radio", { name: /Standard \(Yes\/No\)/i });

    expect(descriptorBtn.getAttribute("aria-checked")).toBe("true");
    expect(standardBtn.getAttribute("aria-checked")).toBe("false");

    // Clicking the already-active mode keeps it selected
    fireEvent.click(descriptorBtn);
    expect(descriptorBtn.getAttribute("aria-checked")).toBe("true");
    expect(standardBtn.getAttribute("aria-checked")).toBe("false");

    // Switching to standard mode updates selection state
    fireEvent.click(standardBtn);
    expect(standardBtn.getAttribute("aria-checked")).toBe("true");
    expect(descriptorBtn.getAttribute("aria-checked")).toBe("false");
  });

  it("uses ToggleGroup for family filter buttons and exposes active selection state", () => {
    render(<GenreGenie />);

    const filterGroup = page().getByRole("radiogroup", { name: /Filter genres by family/i });
    const allRadio = within(filterGroup).getByRole("radio", { name: /^All \(/i });
    const radios = within(filterGroup).getAllByRole("radio");
    const firstFamilyRadio = radios[1]!;

    expect(allRadio.getAttribute("aria-checked")).toBe("true");
    expect(firstFamilyRadio.getAttribute("aria-checked")).toBe("false");

    fireEvent.click(firstFamilyRadio);
    expect(firstFamilyRadio.getAttribute("aria-checked")).toBe("true");
    expect(allRadio.getAttribute("aria-checked")).toBe("false");

    // Clicking active family resets back to All
    fireEvent.click(firstFamilyRadio);
    expect(allRadio.getAttribute("aria-checked")).toBe("true");
    expect(firstFamilyRadio.getAttribute("aria-checked")).toBe("false");
  });

  it("renders certainty progress bar with ARIA attributes and option buttons without nested h3", async () => {
    await startDescriptorSession();

    const progressbar = page().getByRole("progressbar", { name: /Diagnosis certainty/i });
    expect(progressbar.getAttribute("aria-valuemin")).toBe("0");
    expect(progressbar.getAttribute("aria-valuemax")).toBe("100");
    const valueNow = Number(progressbar.getAttribute("aria-valuenow"));
    expect(Number.isNaN(valueNow)).toBe(false);
    expect(valueNow).toBeGreaterThanOrEqual(0);
    expect(valueNow).toBeLessThanOrEqual(100);

    const main = page().getByRole("main");
    const buttons = within(main).getAllByRole("button");
    expect(buttons.length).toBeGreaterThan(0);
    for (const btn of buttons) {
      expect(btn.querySelector("h1, h2, h3, h4, h5, h6")).toBeNull();
    }
  });

  it("exposes aria-expanded and aria-controls on descriptor AnswerTrail chips", async () => {
    await startDescriptorSession();

    // Answer the first descriptor question by clicking the first option card in main
    const main = page().getByRole("main");
    const optionButtons = within(main).getAllByRole("button");
    fireEvent.click(optionButtons[0]!);

    // Find the AnswerTrail chip (numbered "1.")
    const chip = within(main)
      .getAllByRole("button")
      .find((b) => b.hasAttribute("aria-expanded") && b.hasAttribute("aria-controls"));

    expect(chip).toBeDefined();
    expect(chip!.getAttribute("aria-expanded")).toBe("false");
    const controlsId = chip!.getAttribute("aria-controls")!;
    expect(controlsId.length).toBeGreaterThan(0);
    expect(document.getElementById(controlsId)).toBeNull();

    fireEvent.click(chip!);
    expect(chip!.getAttribute("aria-expanded")).toBe("true");
    expect(document.getElementById(controlsId)).not.toBeNull();
  });

  it("exposes aria-expanded and aria-controls on standard AnswerTrail chips", async () => {
    render(<GenreGenie />);

    // Switch to standard mode
    const modeGroup = page().getByRole("radiogroup", { name: /Identification engine mode/i });
    fireEvent.click(within(modeGroup).getByRole("radio", { name: /Standard \(Yes\/No\)/i }));

    const startButton = await page().findByRole("button", { name: /Find Genre/i });
    fireEvent.click(startButton);

    // Answer the first yes/no question
    const yesButton = page().getByRole("button", { name: /^Yes/i });
    fireEvent.click(yesButton);

    const main = page().getByRole("main");
    const chip = within(main)
      .getAllByRole("button")
      .find((b) => b.hasAttribute("aria-expanded") && b.hasAttribute("aria-controls"));

    expect(chip).toBeDefined();
    expect(chip!.getAttribute("aria-expanded")).toBe("false");
    const controlsId = chip!.getAttribute("aria-controls")!;
    expect(controlsId.length).toBeGreaterThan(0);

    fireEvent.click(chip!);
    expect(chip!.getAttribute("aria-expanded")).toBe("true");
    expect(document.getElementById(controlsId)).not.toBeNull();
  });

  it("exposes aria-pressed on comparison rows and accessible labels + suggestion buttons in FeedbackModal", async () => {
    await startDescriptorSession();

    // Drive session to convergence by clicking the first option until Diagnosis renders
    for (let step = 0; step < 15; step++) {
      if (page().queryByRole("button", { name: /Wrong Genre\?/i })) break;
      const main = page().getByRole("main");
      const optionBtn = within(main)
        .getAllByRole("button")
        .find((b) => !b.hasAttribute("aria-expanded") && !b.textContent?.includes("Close"));
      if (!optionBtn) break;
      fireEvent.click(optionBtn);
    }

    const wrongGenreBtn = await page().findByRole("button", { name: /Wrong Genre\?/i });

    // Check runner-up comparison buttons expose aria-pressed
    const main = page().getByRole("main");
    const comparisonButtons = within(main)
      .getAllByRole("button")
      .filter((b) => b.hasAttribute("aria-pressed"));
    expect(comparisonButtons.length).toBeGreaterThan(0);

    const firstCompare = comparisonButtons[0]!;
    expect(firstCompare.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(firstCompare);
    expect(firstCompare.getAttribute("aria-pressed")).toBe("true");

    // Open FeedbackModal and check associated labels and suggestion buttons
    fireEvent.click(wrongGenreBtn);

    const dialog = await page().findByRole("dialog");
    const realGenreInput = within(dialog).getByLabelText(/Real Genre/i);
    const audioSampleInput = within(dialog).getByLabelText(/Audio Sample \(optional\)/i);
    const soundNoteTextarea = within(dialog).getByLabelText(
      /What sound gave it away\? \(optional\)/i,
    );

    expect(realGenreInput.tagName).toBe("INPUT");
    expect(audioSampleInput.tagName).toBe("INPUT");
    expect(soundNoteTextarea.tagName).toBe("TEXTAREA");

    const suggestionButtons = within(dialog)
      .getAllByRole("button")
      .filter((b) => b.hasAttribute("aria-pressed"));
    expect(suggestionButtons.length).toBeGreaterThan(0);

    const firstSuggestion = suggestionButtons[0]!;
    expect(firstSuggestion.getAttribute("type")).toBe("button");
    expect(firstSuggestion.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(firstSuggestion);
    expect(firstSuggestion.getAttribute("aria-pressed")).toBe("true");
  });
});

describe("Root route error views landmarks", () => {
  it("renders a main landmark in NotFoundComponent", async () => {
    const rootRoute = createRootRoute({ component: NotFoundComponent });
    const indexRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: "/",
      component: () => null,
    });
    const router = createRouter({
      routeTree: rootRoute.addChildren([indexRoute]),
      history: createMemoryHistory({ initialEntries: ["/"] }),
    });

    render(<RouterProvider router={router} />);

    await waitFor(() => {
      const main = page().getByRole("main");
      expect(main.tagName).toBe("MAIN");
      expect(within(main).getByText("404")).toBeTruthy();
    });
  });

  it("renders a main landmark in ErrorComponent", async () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const rootRoute = createRootRoute({
        component: () => (
          <ErrorComponent error={new Error("boom")} reset={vi.fn()} info={{ componentStack: "" }} />
        ),
      });
      const indexRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: "/",
        component: () => null,
      });
      const router = createRouter({
        routeTree: rootRoute.addChildren([indexRoute]),
        history: createMemoryHistory({ initialEntries: ["/"] }),
      });

      render(<RouterProvider router={router} />);

      await waitFor(() => {
        const main = page().getByRole("main");
        expect(main.tagName).toBe("MAIN");
        expect(within(main).getByText("This page didn't load")).toBeTruthy();
      });
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });
});
