import type { StorybookConfig } from "storybook-solidjs-vite";

import solid from "../../solid/.storybook/main";

export default {
  ...solid,
  stories: ["../src/**/*.stories.tsx"],
} satisfies StorybookConfig;
