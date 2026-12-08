import assert from "node:assert/strict";
import test from "node:test";
import { extractSharedFormUrl } from "@/lib/shareTarget";

test("extractSharedFormUrl extracts from url param or WhatsApp/Gmail text", () => {
  assert.equal(
    extractSharedFormUrl("?url=https%3A%2F%2Fdocs.google.com%2Fforms%2Fd%2Fe%2F1FAIpQLSdTest%2Fviewform"),
    "https://docs.google.com/forms/d/e/1FAIpQLSdTest/viewform"
  );

  assert.equal(
    extractSharedFormUrl(
      "?title=Intern+Form&text=Apply+before+5PM+at+https%3A%2F%2Fforms.gle%2Fabc123XYZ+today"
    ),
    "https://forms.gle/abc123XYZ"
  );

  assert.equal(
    extractSharedFormUrl(
      "?text=Company+https%3A%2F%2Fexample.com+Form+https%3A%2F%2Fdocs.google.com%2Fforms%2Fd%2F1%2Fviewform"
    ),
    "https://docs.google.com/forms/d/1/viewform"
  );

  assert.equal(extractSharedFormUrl(""), null);
  assert.equal(extractSharedFormUrl("?text=no+link+here"), null);
});
