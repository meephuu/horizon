import { Activity, FolderPlus, LayoutGrid, ListChecks, Plus, Settings, type LucideIcon } from "lucide-react";
import { TitleBar } from "@/components/shell/TitleBar";
import { Sidebar } from "@/components/shell/Sidebar";
import { PageBar } from "@/components/shell/PageBar";
import { Button } from "@/components/ui/button";
import { pageTitles, useNav, type Page } from "@/store/nav";

const pageIcons: Record<Page, LucideIcon> = {
  dashboard: LayoutGrid,
  "my-tasks": ListChecks,
  activity: Activity,
  settings: Settings,
};

export default function App() {
  const page = useNav((s) => s.page);
  const Icon = pageIcons[page];

  return (
    <div className="flex h-full flex-col">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="min-w-0 flex-1 overflow-y-auto">
          <PageBar
            crumbs={
              <>
                <Icon className="size-4" strokeWidth={1.75} />
                {pageTitles[page]}
              </>
            }
            actions={
              page === "dashboard" && (
                <>
                  <Button>
                    <Plus strokeWidth={1.75} />
                    New task
                  </Button>
                  <Button>
                    <FolderPlus strokeWidth={1.75} />
                    Add project
                  </Button>
                </>
              )
            }
          />
          <div className="max-w-[1640px] px-6 pt-5 pb-10">
            <h1>{pageTitles[page]}</h1>
            <section className="card mt-4 p-4">
              <p className="text-sm font-semibold">Nothing here yet</p>
              <p className="mt-1 text-muted-foreground">
                This page gets real data from your project folders in the next part of Step 2.
              </p>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
