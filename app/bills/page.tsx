import { Receipt } from "lucide-react"

export default function BillsPage() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 text-center px-4">
      <div className="p-4 rounded-2xl bg-orange-100">
        <Receipt className="h-10 w-10 text-orange-400" />
      </div>
      <h1 className="text-xl font-bold text-foreground">Bills Payment</h1>
      <p className="text-muted-foreground text-sm max-w-xs">
        This feature is currently unavailable. Please check back later.
      </p>
    </div>
  )
}
