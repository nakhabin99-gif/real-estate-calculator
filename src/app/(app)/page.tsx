import { ScenarioLab } from "../../components/ScenarioLab";
import { loadPageData } from "../../server/page-data";

export default async function ScenariosPage() {
  const data = await loadPageData();
  return <ScenarioLab {...data} />;
}
