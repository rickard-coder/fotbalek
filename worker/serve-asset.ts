type ServeAssetParams = { assets: Fetcher; request: Request }

const YEAR_S = 365 * 24 * 60 * 60

// Files under /assets have a hash of their content in the name, so one the
// browser has never goes stale.
export const serveAsset = async ({ assets, request }: ServeAssetParams) => {
	const asset = await assets.fetch(request)
	// A missing file comes back as the app's page. Kept under a script's name, it
	// would break the app for a year.
	if (asset.headers.get("content-type")?.startsWith("text/html")) {
		return new Response(null, {
			status: 404,
			headers: { "cache-control": "no-store" },
		})
	}
	const response = new Response(asset.body, asset)
	response.headers.set("cache-control", `public, max-age=${YEAR_S}, immutable`)
	return response
}
