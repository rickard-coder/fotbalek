import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider } from "@tanstack/react-router"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { Toaster } from "@/components/ui/sonner"
import { ApiError } from "@/lib/api"
import { router } from "./router"
import "./index.css"

const queryClient = new QueryClient({
	defaultOptions: {
		queries: {
			// A missing or refused thing stays so: show it now instead of asking again.
			retry: (failures, error) =>
				failures < 1 && !(error instanceof ApiError && error.status < 500),
			staleTime: 10_000,
		},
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
