const yoga = require("../index");
const { operationDepth, clientAddress } = require("../security");

const URL = "http://localhost/graphql";
const post = (query, headers = {}) =>
  yoga.fetch(URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ query }),
  });
const json = async (response) => response.json();

describe("GraphQL endpoint hardening", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  describe("CORS", () => {
    beforeEach(() => {
      process.env.CORS_ORIGIN =
        "https://app.example.com, https://admin.example.com";
    });

    it("answers an allow-listed origin with an allow header", async () => {
      const response = await post("{ __typename }", {
        Origin: "https://app.example.com",
      });

      expect(response.headers.get("access-control-allow-origin")).toBe(
        "https://app.example.com"
      );
      expect(response.headers.get("access-control-allow-credentials")).toBe(
        "true"
      );
    });

    it("allows the headers the client's upload link sends in a preflight", async () => {
      const response = await yoga.fetch(URL, {
        method: "OPTIONS",
        headers: {
          Origin: "https://app.example.com",
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers":
            "content-type,authorization,apollo-require-preflight",
        },
      });

      const allowed = (
        response.headers.get("access-control-allow-headers") || ""
      )
        .toLowerCase()
        .split(",")
        .map((name) => name.trim());
      expect(allowed).toEqual(
        expect.arrayContaining([
          "content-type",
          "authorization",
          "apollo-require-preflight",
        ])
      );
    });

    it("sends no allow header to an origin outside the list", async () => {
      const response = await post("{ __typename }", {
        Origin: "https://evil.example.com",
      });

      expect(response.headers.get("access-control-allow-origin")).toBeNull();
    });

    it("answers a preflight from a foreign origin without an allow header", async () => {
      const response = await yoga.fetch(URL, {
        method: "OPTIONS",
        headers: {
          Origin: "https://evil.example.com",
          "Access-Control-Request-Method": "POST",
        },
      });

      expect(response.headers.get("access-control-allow-origin")).toBeNull();
    });

    it("sends no allow header when the request has no Origin", async () => {
      const response = await post("{ __typename }");

      expect(response.headers.get("access-control-allow-origin")).toBeNull();
    });

    it("falls back to the client's own origin when CORS_ORIGIN is not set", async () => {
      delete process.env.CORS_ORIGIN;
      process.env.CLIENT_URL = "https://client.example.com";

      const own = await post("{ __typename }", {
        Origin: "https://client.example.com",
      });
      const other = await post("{ __typename }", {
        Origin: "https://app.example.com",
      });

      expect(own.headers.get("access-control-allow-origin")).toBe(
        "https://client.example.com"
      );
      expect(other.headers.get("access-control-allow-origin")).toBeNull();
    });
  });

  describe("query depth", () => {
    const nested = (levels) =>
      `{ me ${"{ a ".repeat(levels - 1)}${"}".repeat(levels - 1)} }`;

    it("rejects a query deeper than the configured limit", async () => {
      process.env.GRAPHQL_MAX_DEPTH = "3";

      const result = await json(await post(nested(5)));

      expect(result.errors[0].extensions.code).toBe("QUERY_TOO_DEEP");
      expect(result.errors[0].message).toContain("depth 5, maximum 3");
    });

    it("does not execute a query that is too deep", async () => {
      process.env.GRAPHQL_MAX_DEPTH = "2";

      const result = await json(await post(nested(4)));

      expect(result.data).toBeUndefined();
    });

    it("counts depth through fragments and ignores introspection fields", () => {
      const { parse } = require("graphql");
      const doc = parse(`
        query { a { ...F } }
        fragment F on T { b { c } }
        query I { __schema { types { name } } }
      `);
      const fragments = { F: doc.definitions[1] };

      expect(operationDepth(doc.definitions[0], fragments)).toBe(3);
      expect(operationDepth(doc.definitions[2], fragments)).toBe(0);
    });

    it("survives a fragment cycle", () => {
      const { parse } = require("graphql");
      const doc = parse(`
        query { ...A }
        fragment A on T { x { ...B } }
        fragment B on T { y { ...A } }
      `);
      const fragments = { A: doc.definitions[1], B: doc.definitions[2] };

      expect(operationDepth(doc.definitions[0], fragments)).toBe(2);
    });

    it("accepts a query within the limit", async () => {
      process.env.GRAPHQL_MAX_DEPTH = "5";

      const result = await json(await post("{ __typename }"));

      expect(result.data).toEqual({ __typename: "Query" });
    });
  });

  describe("introspection", () => {
    const introspect = () => post("{ __schema { queryType { name } } }");

    it("is allowed outside production", async () => {
      process.env.NODE_ENV = "development";

      const result = await json(await introspect());

      expect(result.data.__schema.queryType.name).toBe("Query");
    });

    it("is refused in production", async () => {
      process.env.NODE_ENV = "production";

      const result = await json(await introspect());

      expect(result.data).toBeUndefined();
      expect(result.errors[0].message).toMatch(/introspection/i);
    });

    it("still serves ordinary queries in production", async () => {
      process.env.NODE_ENV = "production";

      const result = await json(await post("{ __typename }"));

      expect(result.errors).toBeUndefined();
    });
  });

  describe("client address", () => {
    const request = (forwarded) => ({
      headers: new Headers(forwarded ? { "x-forwarded-for": forwarded } : {}),
    });
    const req = { socket: { remoteAddress: "10.0.0.9" } };

    it("uses the socket address when no proxy is trusted", () => {
      delete process.env.TRUST_PROXY;
      expect(clientAddress({ request: request("1.1.1.1"), req })).toBe(
        "10.0.0.9"
      );
    });

    it("uses the last forwarded entry behind a trusted proxy", () => {
      process.env.TRUST_PROXY = "true";
      expect(
        clientAddress({ request: request("6.6.6.6, 203.0.113.7"), req })
      ).toBe("203.0.113.7");
    });

    it("falls back to the socket address without a forwarded header", () => {
      process.env.TRUST_PROXY = "true";
      expect(clientAddress({ request: request(null), req })).toBe("10.0.0.9");
    });
  });
});
