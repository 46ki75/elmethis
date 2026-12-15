import tideChart from "../tide-chart.svg?no-inline";
import { blockMeta, type BlockStory } from "./document";
import chimes from "./survey-chimes.mp3?no-inline";
import tideCycle from "./tide-cycle.webm?no-inline";
import wave from "./wave.svg?no-inline";

export default {
  ...blockMeta,
  title: "JSON Render/Block Types/Media and Embeds",
  tags: ["autodocs"],
};

/** A link preview with supplied metadata, thumbnail and favicon. */
export const Bookmark: BlockStory = {
  args: {
    spec: {
      root: "station",
      elements: {
        station: {
          type: "Bookmark",
          props: {
            title: "NOAA Tides & Currents",
            description:
              "Look up local stations, tide predictions and real-time water levels.",
            url: "https://tidesandcurrents.noaa.gov/",
            image: tideChart,
            favicon: wave,
          },
        },
      },
    },
  },
};

/** Select the chart to open a larger view. */
export const BlockImage: BlockStory = {
  args: {
    spec: {
      root: "chart",
      elements: {
        chart: {
          type: "BlockImage",
          props: {
            src: tideChart,
            alt: "The tide falls from 03:00 to a low of 0.3 m at 09:00, then rises until 15:00.",
            caption: "North cove · Illustrative tide heights",
          },
        },
      },
    },
  },
};

/** Download the local SVG using the supplied filename. */
export const File: BlockStory = {
  args: {
    spec: {
      root: "attachment",
      elements: {
        attachment: {
          type: "File",
          props: {
            src: tideChart,
            name: "north-cove.svg",
            filesize: "0.65 KB",
          },
        },
      },
    },
  },
};

/** A six-second chime with a short seek interval. Playback starts on demand. */
export const Audio: BlockStory = {
  args: {
    spec: {
      root: "signal",
      elements: {
        signal: {
          type: "Audio",
          props: {
            src: chimes,
            title: "Survey timer · Three chimes",
            artist: "North cove field kit",
            seekStep: 2,
          },
        },
      },
    },
  },
};

/** Play a silent animation of the marker tracing the tide curve. */
export const Video: BlockStory = {
  args: {
    spec: {
      root: "cycle",
      elements: {
        cycle: {
          type: "Video",
          props: {
            src: tideCycle,
            poster: tideChart,
            title: "North cove tide cycle",
            muted: true,
            loop: true,
            caption:
              "The marker follows twelve hours of falling and rising water in six seconds.",
          },
        },
      },
    },
  },
};

/** Inline HTML runs in a sandboxed frame without scripts or same-origin access. */
export const Html: BlockStory = {
  name: "HTML",
  args: {
    spec: {
      root: "forecast",
      elements: {
        forecast: {
          type: "Html",
          props: {
            title: "Survey window",
            height: 112,
            html: `<style>
  body { margin: 0; padding: 1rem; background: #e3f4f5; color: #174e60; font: 1rem/1.6 system-ui; border-radius: 8px; }
  meter { display: block; margin-top: .5rem; width: 100%; }
</style>
<strong>Survey window</strong> · 45 of 90 minutes left
<meter aria-label="Minutes remaining" value="45" max="90"></meter>`,
          },
        },
      },
    },
  },
};

/** Use an explicit placeholder for a source block the catalog cannot represent. */
export const Unsupported: BlockStory = {
  args: {
    spec: {
      root: "map",
      elements: {
        map: {
          type: "Unsupported",
          props: { details: "Interactive map · North cove sampling stations" },
        },
      },
    },
  },
};
