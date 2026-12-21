import { ContrastChart } from "@/components/showcase/contrast-chart";
import { ControlGallery } from "@/components/showcase/control-gallery";
import { TokenTable } from "@/components/showcase/token-table";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { families, neutralExtras, tokenRows } from "@/lib/tokens";

const spacing = [
  { name: "4", px: 4, note: "Inside dense controls" },
  { name: "8", px: 8, note: "Tight gaps" },
  { name: "13", px: 13, note: "Control padding" },
  { name: "21", px: 21, note: "Section padding" },
  { name: "34", px: 34, note: "Page padding" },
  { name: "55", px: 55, note: "Major breaks" },
];

export function ShowcaseView() {
  return (
    <div className="flex flex-col gap-phi-55">
      <header className="grid items-start gap-phi-21 lg:grid-cols-[minmax(0,61.8fr)_minmax(0,38.2fr)]">
        <div className="flex flex-col gap-phi-13">
          <p className="text-dense font-medium text-link">Optivexa Lead Hub</p>
          <h1 className="text-heading font-medium tracking-tight">Design system</h1>
          <p className="max-w-2xl text-text-muted">
            Lime is the action color. Black and white carry the layout. Every swatch
            below is a named token, and components use those names rather than raw hex.
          </p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Type</CardTitle>
          </CardHeader>
          <CardBody className="flex flex-col gap-phi-13">
            <p className="text-display font-medium leading-none">Aa</p>
            <p className="text-dense text-text-muted">
              Display is 68px and reserved for the login hero. This page uses the 42px heading.
              Body is 16px. Tables use 14px.
            </p>
          </CardBody>
        </Card>
      </header>

      <section className="flex flex-col gap-phi-21">
        <h2 className="text-subheading font-medium">Color families</h2>
        <div className="grid gap-phi-21">
          {Object.entries(families).map(([family, scale]) => (
            <div key={family} className="flex flex-col gap-phi-8">
              <h3 className="text-body font-medium capitalize">{family}</h3>
              <div className="grid grid-cols-2 gap-phi-8 sm:grid-cols-4 lg:grid-cols-6">
                {Object.entries(scale).map(([step, token]) => (
                  <div key={`${family}-${step}`} className="overflow-hidden rounded-control border border-border">
                    <div className="h-phi-55" style={{ backgroundColor: token.hex }} />
                    <div className="flex flex-col gap-phi-4 p-phi-8">
                      <span className="text-dense font-medium">
                        {family}-{step}
                      </span>
                      <span className="font-mono text-dense text-text-muted">{token.hex}</span>
                      <span className="text-dense text-text-muted">{token.source}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
          <p className="text-dense text-text-muted">
            Sheet extras: surface hover {neutralExtras.hover.hex}, neutral pressed{" "}
            {neutralExtras.pressed.hex}. Success, warning, and error are proposed semantic
            families. Success always includes an icon so it is not confused with brand lime.
          </p>
        </div>
      </section>

      <section className="flex flex-col gap-phi-13">
        <h2 className="text-subheading font-medium">Contrast</h2>
        <p className="max-w-2xl text-text-muted">
          The dashed line is the 4.5:1 text floor. Highlighted bars use primary-800 on light
          backgrounds and primary-500 on dark ones.
        </p>
        <ContrastChart />
      </section>

      <section className="flex flex-col gap-phi-13">
        <h2 className="text-subheading font-medium">Spacing</h2>
        <ul className="grid gap-phi-8 sm:grid-cols-2 lg:grid-cols-3">
          {spacing.map((step) => (
            <li key={step.name} className="flex items-center gap-phi-13 rounded-control border border-border p-phi-13">
              <span className="block h-phi-8 bg-action" style={{ width: step.px }} />
              <span className="flex flex-col">
                <span className="text-dense font-medium">{step.px}px</span>
                <span className="text-dense text-text-muted">{step.note}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <ControlGallery />

      <section className="flex flex-col gap-phi-13">
        <h2 className="text-subheading font-medium">Token table</h2>
        <p className="text-text-muted">{tokenRows.length} named colors, including the two sheet extras.</p>
        <TokenTable />
      </section>
    </div>
  );
}
