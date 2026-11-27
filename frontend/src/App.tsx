import { Routes, Route } from "react-router-dom";
import PlannerLayout from "@/components/PlannerLayout";
import { PlannerProvider } from "@/context/PlannerContext";
import Day from "@/pages/Day";
import Home from "@/pages/Home";
import Month from "@/pages/Month";
import Year from "@/pages/Year";
import Week from "@/pages/Week";
import Habits from "@/pages/Habits";
import Settings from "@/pages/Settings";
import Tasks from "@/pages/Tasks";
import ShortTermGoals from "@/pages/ShortTermGoals";
import LongTermGoals from "@/pages/LongTermGoals";
import Auth from "@/pages/Auth";
import Team from "@/pages/Team";
import TeamDetail from "@/pages/TeamDetail";
import { AuthProvider, useAuth } from "@/lib/auth";
import { SyncProvider } from "@/context/SyncContext";

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
function Shell() {
  const { user } = useAuth();
  // A different account means a different local database, so the planner remounts and loads the right one.
  return (
    <PlannerProvider key={user?.id ?? "guest"}>
      <PlannerLayout>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/day" element={<Day />} />
          <Route path="/day/:date" element={<Day />} />
          <Route path="/month/:yearMonth?" element={<Month />} />
          <Route path="/year/:year?" element={<Year />} />
          <Route path="/week/:yearWeek?" element={<Week />} />
          <Route path="/habits/:yearMonth?" element={<Habits />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/tasks" element={<Tasks />} />
          <Route path="/goals/short-term" element={<ShortTermGoals />} />
          <Route path="/goals/long-term" element={<LongTermGoals />} />
          <Route path="/login" element={<Auth initialMode="login" />} />
          <Route path="/signup" element={<Auth initialMode="signup" />} />
          <Route path="/team" element={<Team />} />
          <Route path="/team/:teamId" element={<TeamDetail />} />
        </Routes>
      </PlannerLayout>
    </PlannerProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <SyncProvider>
        <Shell />
      </SyncProvider>
    </AuthProvider>
  );
}
