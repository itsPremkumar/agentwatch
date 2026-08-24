import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Badge } from "./Badge.js";
import { Button } from "./Button.js";
import { Card } from "./Card.js";
import { Table, TableHead, TableBody, TableRow, TableCell } from "./Table.js";
import { StatusIndicator } from "./StatusIndicator.js";
import { AlertBanner } from "./AlertBanner.js";
import { cn } from "./utils.js";

afterEach(cleanup);

describe("Badge", () => {
  it("renders children", () => {
    render(<Badge>Active</Badge>);
    expect(screen.getByText("Active")).toBeTruthy();
  });
  it("applies variant classes", () => {
    const { container } = render(<Badge variant="destructive">x</Badge>);
    expect(container.querySelector("span")?.className).toContain("bg-red-600");
  });
  it("default variant is blue", () => {
    const { container } = render(<Badge>default</Badge>);
    expect(container.querySelector("span")?.className).toContain("bg-blue-600");
  });
  it("outline variant has border", () => {
    const { container } = render(<Badge variant="outline">o</Badge>);
    expect(container.querySelector("span")?.className).toContain("border");
  });
});

describe("Button", () => {
  it("renders children and onClick fires", () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Click me</Button>);
    fireEvent.click(screen.getByText("Click me"));
    expect(onClick).toHaveBeenCalledOnce();
  });
  it("disabled button is not clickable", () => {
    const onClick = vi.fn();
    render(<Button disabled onClick={onClick}>x</Button>);
    fireEvent.click(screen.getByText("x"));
    expect(onClick).not.toHaveBeenCalled();
  });
  it("variants apply correct classes", () => {
    const { container: a } = render(<Button variant="secondary">a</Button>);
    const { container: b } = render(<Button variant="outline">b</Button>);
    const { container: c } = render(<Button variant="destructive">c</Button>);
    expect(a.querySelector("button")?.className).toContain("bg-slate-200");
    expect(b.querySelector("button")?.className).toContain("border");
    expect(c.querySelector("button")?.className).toContain("bg-red-600");
  });
  it("size prop changes padding", () => {
    const { container: sm } = render(<Button size="sm">s</Button>);
    const { container: lg } = render(<Button size="lg">l</Button>);
    expect(sm.querySelector("button")?.className).toContain("h-8");
    expect(lg.querySelector("button")?.className).toContain("h-12");
  });
});

describe("Card", () => {
  it("renders children and optional header", () => {
    render(<Card header="Title">Body</Card>);
    expect(screen.getByText("Title")).toBeTruthy();
    expect(screen.getByText("Body")).toBeTruthy();
  });
  it("renders without header", () => {
    render(<Card>Only body</Card>);
    expect(screen.getByText("Only body")).toBeTruthy();
  });
});

describe("Table", () => {
  it("renders rows + cells", () => {
    render(
      <Table>
        <TableHead>
          <TableRow>
            <TableCell>h1</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          <TableRow>
            <TableCell>d1</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    expect(screen.getByText("h1")).toBeTruthy();
    expect(screen.getByText("d1")).toBeTruthy();
  });
});

describe("StatusIndicator", () => {
  it("renders with default label = status", () => {
    render(<StatusIndicator status="running" />);
    expect(screen.getByText("running")).toBeTruthy();
  });
  it("uses custom label when provided", () => {
    render(<StatusIndicator status="success" label="Done" />);
    expect(screen.getByText("Done")).toBeTruthy();
  });
  it("renders all 5 status variants", () => {
    const statuses = ["running", "idle", "success", "error", "warning"];
    statuses.forEach((s) => {
      const { container } = render(<StatusIndicator status={s as any} />);
      expect(container.querySelector(".rounded-full")).toBeTruthy();
    });
  });
});

describe("AlertBanner", () => {
  it("renders children", () => {
    render(<AlertBanner>Hello</AlertBanner>);
    expect(screen.getByText("Hello")).toBeTruthy();
  });
  it("renders optional title", () => {
    render(<AlertBanner title="Heads up">Body</AlertBanner>);
    expect(screen.getByText("Heads up")).toBeTruthy();
  });
  it("applies variant classes", () => {
    const { container: d } = render(<AlertBanner variant="destructive">x</AlertBanner>);
    expect(d.querySelector("div")?.className).toContain("bg-red-50");
  });
});

describe("cn", () => {
  it("joins truthy classes", () => {
    expect(cn("a", "b", false, undefined, "c")).toBe("a b c");
  });
  it("returns empty for all-falsy", () => {
    expect(cn(false, undefined, null)).toBe("");
  });
});
