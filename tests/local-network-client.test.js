const assert = require("node:assert/strict");
const client = require("../ai/local-network-client.js");

assert.deepEqual(
  client.endpointCandidates("http://127.0.0.1:11434"),
  ["http://127.0.0.1:11434", "http://localhost:11434"]
);

let requestOptions;
const fetchMock = async (url, options) => {
  requestOptions = options;
  assert.equal(url, "http://127.0.0.1:11434/api/tags");
  return {
    ok: true,
    status: 200,
    async json() {
      return {
        models: [{
          name: "llama3.2:latest",
          size: 2019393189,
          details: { parameter_size: "3.2B" }
        }]
      };
    }
  };
};

(async () => {
  const result = await client.listModels({
    endpoint: "http://127.0.0.1:11434"
  }, fetchMock);

  assert.equal(result.models[0].id, "llama3.2:latest");
  assert.equal(result.models[0].parameters, "3.2B");
  assert.equal(requestOptions.targetAddressSpace, "loopback");
  assert.equal(requestOptions.cache, "no-store");
  console.log("All foreground local-network client tests passed.");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
