import { defineConfig } from "vite";
import {memberRecordingPlugin} from "./scripts/member-recording-plugin.mjs";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
export default defineConfig({plugins:[memberRecordingPlugin(),react()],define:{__PROMPTER_RELEASE__:JSON.stringify({version:"TPX integration preview",commit:"93bc978653d33222f5e159fb676cb5529c65e0cd",channel:"preview"})},build:{rollupOptions:{input:{ntts:resolve(process.cwd(),"ntts-preview/index.html"),main:resolve(process.cwd(),"index.html"),prompterson:resolve(process.cwd(),"prompterson/index.html")}}}});
