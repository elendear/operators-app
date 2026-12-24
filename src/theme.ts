import type { ThemeConfig } from "antd";

export const theme: ThemeConfig = {
  token: {
    fontFamily: '"Segoe UI", Arial, sans-serif',
    colorPrimary: "#465b6b",
    colorLink: "#465b6b",
    colorLinkHover: "#303f4b",
    colorFillTertiary: "#f4f4f1",
    colorText: "#262724",
    colorTextSecondary: "#64645f",
    colorBorder: "#989992",
    colorError: "#d12d41",
    colorSuccess: "#007c68",
    colorSuccessBg: "#e1f6f1",
    borderRadius: 6,
    controlHeight: 36,
    controlHeightLG: 44,
  },
  components: {
    Button: {
      fontWeight: 600,
      defaultShadow: "none",
      primaryShadow: "none",
      dangerShadow: "none",
    },
    Tag: { defaultBg: "#eeeee9", defaultColor: "#484943" },
    Select: { optionHeight: 42, optionSelectedBg: "#e7ecee" },
  },
};
