// 3dfolio-owned: Members control for the cloud diagram header.
import { useContext, useState } from "react";
import { Button } from "@douyinfe/semi-ui";
import { IdContext } from "../components/Workspace";
import { MEMBER_TEXT } from "./members";
import MembersModal from "./MembersModal";

export default function MembersButton({ core }) {
  const { cloudDiagramId } = useContext(IdContext);
  const [openId, setOpenId] = useState("");
  if (!cloudDiagramId) return null;

  return (
    <>
      <Button
        theme="light"
        type="tertiary"
        className="!text-base !px-5 !py-[18px] !rounded-md"
        icon={<i className="bi bi-people" />}
        onClick={() => setOpenId(cloudDiagramId)}
      >
        {MEMBER_TEXT.button}
      </Button>
      {openId === cloudDiagramId && (
        <MembersModal
          key={cloudDiagramId}
          diagramId={cloudDiagramId}
          core={core}
          visible
          onClose={() => setOpenId("")}
        />
      )}
    </>
  );
}
