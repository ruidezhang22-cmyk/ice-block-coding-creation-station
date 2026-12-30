export function GET() {
  return Response.json(
    { service: "iceblock", status: "ok", release: "teaching-13" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
