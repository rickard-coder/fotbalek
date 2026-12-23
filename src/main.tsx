import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider } from "@tanstack/react-router"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { Toaster } from "@/components/ui/sonner"
import { isRefusal } from "@/lib/api"
import { router } from "./router"
import "./index.css"

const queryClient = new QueryClient({
	defaultOptions: {
		queries: {
			// A missing or refused thing stays so: show it now instead of asking again.
			retry: (failures, error) => failures < 1 && !isRefusal(error),
			staleTime: 10_000,
			// Offline, a request fails at once with a message; waiting for the
			// connection would leave a dead button and send a tap much later.
			networkMode: "always",
			refetchOnReconnect: true,
		},
		mutations: { networkMode: "always" },
	},
})

createRoot(document.getElementById("root")!).render(
	<StrictMode>
		<QueryClientProvider client={queryClient}>
			<RouterProvider router={router} />
			<Toaster position="top-center" />
		</QueryClientProvider>
	</StrictMode>,
)
