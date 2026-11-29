import type { Meta, StoryObj } from "@storybook/vue3-vite";
import { onBeforeUnmount, ref } from "vue";
import { mdiAccountOutline } from "@mdi/js";

import { ElmSelect, type ElmSelectOption } from "./elm-select";
import { ElmInlineIcon } from "../icon/elm-inline-icon";
import { ElmMdiIcon } from "../icon/elm-mdi-icon";
import { ElmInlineText } from "../typography/elm-inline-text";

const MiniMax =
  "https://registry.npmmirror.com/@lobehub/icons-static-svg/latest/files/icons/minimax-color.svg";
const OpenAI =
  "https://registry.npmmirror.com/@lobehub/icons-static-svg/latest/files/icons/openai.svg";
const Claude =
  "https://registry.npmmirror.com/@lobehub/icons-static-svg/latest/files/icons/claude-color.svg";

const ModelOption = (props: { label: string; icon: string }) => (
  <>
    <ElmInlineIcon src={props.icon} alt="" />
    <ElmInlineText>{props.label}</ElmInlineText>
  </>
);

const OPTIONS: ElmSelectOption[] = [
  { id: "minimax/minimax-m2.5", label: "MiniMax: MiniMax M2.5", icon: MiniMax },
  { id: "minimax/minimax-m2.7", label: "MiniMax: MiniMax M2.7", icon: MiniMax },
  { id: "openai/gpt-5.4-nano", label: "OpenAI: GPT-5.4 Nano", icon: OpenAI },
  { id: "openai/gpt-5.4-mini", label: "OpenAI: GPT-5.4 Mini", icon: OpenAI },
  {
    id: "anthropic/claude-sonnet-4.6",
    label: "Anthropic: Claude Sonnet 4.6",
    icon: Claude,
  },
  {
    id: "anthropic/claude-opus-4.7",
    label: "Anthropic: Claude Opus 4.7",
    icon: Claude,
  },
].map(({ id, label, icon }) => ({
  id,
  Content: () => <ModelOption label={label} icon={icon} />,
}));

const meta = {
  title: "Components/Form/elm-select",
  component: ElmSelect,
  tags: ["autodocs"],
  args: {
    label: "Select",
    options: OPTIONS,
  },
} satisfies Meta<typeof ElmSelect>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = {};

export const WithIcon: Story = {
  args: {
    label: "Select with icon",
  },
  render: (args) => ({
    components: { ElmSelect, ElmMdiIcon },
    setup() {
      return { args, mdiAccountOutline };
    },
    template: `
      <ElmSelect v-bind="args">
        <template #icon><ElmMdiIcon :path="mdiAccountOutline" /></template>
      </ElmSelect>
    `,
  }),
};

export const Disabled: Story = {
  args: { disabled: true },
};

export const Frameless: Story = { args: { frameless: true } };

export const Loading: Story = {
  args: { isLoading: true },
};

export const Controlled: Story = {
  render: (args) => ({
    components: { ElmSelect },
    setup() {
      const selectedOptionId = ref<string | null>(null);
      return { args, selectedOptionId };
    },
    template: `
      <div style="display: flex; flex-direction: column; gap: 1rem">
        <ElmSelect v-bind="args" label="Controlled select" v-model:selected-option-id="selectedOptionId" />
        <div style="font-family: monospace; font-size: 0.85rem">
          <div>selected: {{ selectedOptionId ?? "none" }}</div>
        </div>
        <button @click="selectedOptionId = null">Clear selection</button>
      </div>
    `,
  }),
};

export const LoadingAfterSelection: Story = {
  render: (args) => ({
    components: { ElmSelect },
    setup() {
      const selectedOptionId = ref<string | null>(null);
      const isLoading = ref(false);
      let timer: ReturnType<typeof setTimeout> | undefined;

      onBeforeUnmount(() => clearTimeout(timer));

      const handleSelectionChange = (id: string | null) => {
        selectedOptionId.value = id;
        isLoading.value = true;
        clearTimeout(timer);
        timer = setTimeout(() => (isLoading.value = false), 3000);
      };

      return { args, selectedOptionId, isLoading, handleSelectionChange };
    },
    template: `
      <div>
        <ElmSelect
          v-bind="args"
          :selected-option-id="selectedOptionId"
          @update:selected-option-id="handleSelectionChange"
          :is-loading="isLoading"
          :aria-busy="isLoading"
        />
        <div role="status">{{ isLoading ? "Loading…" : "Ready" }}</div>
      </div>
    `,
  }),
};
