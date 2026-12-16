import { test, expect } from "bun:test";
import Anthropic from "@anthropic-ai/sdk";
import { createDocuments } from "./artifacts.ts";

test("provider cleanup includes rejected files even if download validation fails", async () => {
  const deleted: string[] = [];
  const client = new Anthropic({
    apiKey: "offline",
    maxRetries: 0,
    fetch: async (url, init) => {
      const path = new URL(url instanceof Request ? url.url : url).pathname;
      if (path === "/v1/messages")
        return Response.json({
          stop_reason: "end_turn",
          content: [
            {
              type: "bash_code_execution_tool_result",
              content: {
                type: "bash_code_execution_result",
                content: [{ file_id: "file_pdf" }, { file_id: "file_intermediate" }],
              },
            },
          ],
        });
      if (init?.method === "DELETE") {
        deleted.push(path);
        return Response.json({ deleted: true });
      }
      if (path.endsWith("/content")) return new Response("wrong format");
      return Response.json({
        filename: path.endsWith("_pdf") ? "output.pdf" : "notes.txt",
        downloadable: true,
        size_bytes: 12,
      });
    },
  });
  const error = await createDocuments(client, ["pdf"], "Test", undefined).catch((e) => e);
  expect(error).toBeInstanceOf(Error);
  expect(error.message).toBe("Invalid PDF");
  expect(deleted).toEqual(["/v1/files/file_pdf", "/v1/files/file_intermediate"]);
});
