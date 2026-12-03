
import { Search, Bell, ChevronDown, UserRound } from "lucide-react";

export default function Navbar() {
  const storedUser =
    localStorage.getItem("user") ||
    sessionStorage.getItem("user");

  let user = null;

  try {
    user = storedUser ? JSON.parse(storedUser) : null;
  } catch {
    user = null;
  }

  return (
    <header className="h-18 bg-white border-b border-gray-200 flex items-center justify-between px-6">

      <div className="flex items-center gap-3 bg-gray-50 border border-gray-200 rounded-lg px-4 py-2 w-80">
        <Search size={19} className="text-gray-400" />

        <input
          type="text"
          placeholder="Search"
          className="bg-transparent outline-none w-full text-sm"
        />
      </div>

      <div className="flex items-center gap-5">

        <button className="relative text-gray-600">
          <Bell size={24} />
          <span className="absolute top-0 right-0 w-2.5 h-2.5 bg-red-500 rounded-full" />
        </button>

        <div className="flex items-center gap-3">

          <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center">
            <UserRound className="text-purple-700" />
          </div>

          <div>
            <p className="text-sm font-semibold">
              {user?.name || "User"}
            </p>

            <p className="text-xs text-gray-400">
              {user?.email || ""}
            </p>
          </div>

          <ChevronDown size={16} />

        </div>

      </div>
    </header>
  );
}
