import "react";

declare module "react" {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- augments react's CSSProperties
  interface CSSProperties {
    "--shiny-width"?: string;
    "--sidebar-width"?: string;
    "--sidebar-width-icon"?: string;
    "--skeleton-width"?: string;
  }
}
