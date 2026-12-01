import { useCallback, useContext, useEffect, useState, useMemo } from "react";
import { IdContext } from "../../Workspace";
import { useTranslation } from "react-i18next";
import { Button, Spin, Steps, Tag, Toast, Tooltip } from "@douyinfe/semi-ui";
import { IconPlus } from "@douyinfe/semi-icons";
// 3dfolio: versions come from the cloud API (cloud/client.js), not from Gists.
import { cloudApi, VERSION_FILENAME } from "../../../cloud/client";
import { MESSAGES, serverMessage } from "../../../cloud/cloudCore";
import { DateTime } from "luxon";
import {
  useAreas,
  useDiagram,
  useEnums,
  useLayout,
  useNotes,
  useTransform,
  useTypes,
  useViews,
} from "../../../hooks";
import { databases } from "../../../data/databases";
import Migration from "./Migration";
import { DB } from "../../../data/constants";

const LIMIT = 10;

export default function Versions({ open, title, setTitle }) {
  // 3dfolio: read the open cloud diagram id and its role.
  const { cloudDiagramId: gistId, cloudRole, version, setVersion } = useContext(IdContext);
  const { areas, setAreas } = useAreas();
  const { setLayout } = useLayout();
  const { database, tables, relationships, setTables, setRelationships } =
    useDiagram();
  const { notes, setNotes } = useNotes();
  const { types, setTypes } = useTypes();
  const { enums, setEnums } = useEnums();
  const { views, setViews } = useViews();
  const { transform } = useTransform();
  const { t, i18n } = useTranslation();
  const [isLoading, setIsLoading] = useState(false);
  const [versions, setVersions] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [cursor, setCursor] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [loadingVersion, setLoadingVersion] = useState(null);
  const [selectedVersion, setSelectedVersion] = useState(null);
  const [versionToCompareTo, setVersionToCompareTo] = useState(null);

  const diagramToString = useCallback(() => {
    return JSON.stringify({
      title,
      tables,
      relationships: relationships,
      notes: notes,
      subjectAreas: areas,
      views: views,
      database: database,
      ...(databases[database].hasTypes && { types: types }),
      ...(databases[database].hasEnums && { enums: enums }),
      transform: transform,
    });
  }, [
    areas,
    notes,
    tables,
    relationships,
    database,
    title,
    enums,
    types,
    views,
    transform,
  ]);

  const currentStep = useMemo(() => {
    if (!version) return 0;
    return versions.findIndex((v) => v.version === version);
  }, [version, versions]);

  const loadVersion = useCallback(
    async (sha) => {
      try {
        setLoadingVersion(sha);
        // 3dfolio: read the version from the cloud API.
        const version = await cloudApi.getVersion(gistId, sha);
        setVersion(sha);
        setLayout((prev) => ({ ...prev, readOnly: true }));

        if (!version.data.files[VERSION_FILENAME]) {
          return;
        }

        const content = version.data.files[VERSION_FILENAME].content;
        const parsedDiagram = JSON.parse(content);

        setTables(parsedDiagram.tables);
        setRelationships(parsedDiagram.relationships);
        setAreas(parsedDiagram.subjectAreas);
        setNotes(parsedDiagram.notes);
        setViews(parsedDiagram.views ?? []);
        setTitle(parsedDiagram.title);

        if (databases[database].hasTypes) {
          setTypes(parsedDiagram.types);
        }

        if (databases[database].hasEnums) {
          setEnums(parsedDiagram.enums);
        }
      } catch (e) {
        Toast.error(t("failed_to_load_diagram"));
      } finally {
        setLoadingVersion(null);
      }
    },
    [
      t,
      gistId,
      setTables,
      setRelationships,
      setAreas,
      setVersion,
      setLayout,
      database,
      setNotes,
      setTypes,
      setEnums,
      setViews,
      setTitle,
    ],
  );

  // 3dfolio: no local cache (others record versions too); a functional update keeps this callback stable.
  const getRevisions = useCallback(
    async (cursorParam) => {
      try {
        if (!gistId) return;

        setIsLoading(true);

        const res = await cloudApi.listVersions(gistId, {
          limit: LIMIT,
          cursor: cursorParam,
        });

        setVersions((prev) => (cursorParam ? [...prev, ...res.data] : res.data));
        setHasMore(res.pagination.hasMore);
        setCursor(res.pagination.cursor);
      } catch (e) {
        Toast.error(t("oops_smth_went_wrong"));
      } finally {
        setIsLoading(false);
      }
    },
    [gistId, t],
  );

  // 3dfolio: the server compares with the newest version and answers recorded: false when nothing changed.
  const recordVersion = async () => {
    try {
      setIsRecording(true);
      const { recorded } = await cloudApi.recordVersion(
        gistId,
        diagramToString(),
      );
      if (!recorded) {
        Toast.info(t("no_changes_to_record"));
        return;
      }

      await getRevisions();
    } catch (e) {
      const reason = serverMessage(e);
      Toast.error(
        reason
          ? `${t("failed_to_record_version")}: ${reason}`
          : t("failed_to_record_version"),
      );
    } finally {
      setIsRecording(false);
    }
  };

  const getVersionToCompareTo = useCallback(async () => {
    if (!selectedVersion) return null;

    const currentIndex = versions.findIndex(
      (v) => v.version === selectedVersion,
    );

    if (currentIndex === -1) return null;

    if (currentIndex === versions.length - 1 && hasMore) {
      // 3dfolio: the next older version, from the cloud API.
      const res = await cloudApi.listVersions(gistId, { limit: 1, cursor });
      const version = res.data.length ? res.data[0].version : "null";

      if (version === selectedVersion) return null;

      return version;
    } else {
      return versions[currentIndex + 1]?.version || "null";
    }
  }, [selectedVersion, versions, gistId, cursor, hasMore]);

  useEffect(() => {
    const getVersionToCompare = async () => {
      const versionToCompare = await getVersionToCompareTo();
      setVersionToCompareTo(versionToCompare);
    };
    getVersionToCompare();
  }, [selectedVersion, getVersionToCompareTo]);

  useEffect(() => {
    if (gistId && open) {
      getRevisions();
    }
  }, [gistId, open, getRevisions]);

  return (
    <div className="mx-5 relative h-full">
      <div className="sticky top-0 z-10 sidesheet-theme pb-2">
        <Button
          block
          icon={isRecording ? <Spin /> : <IconPlus />}
          // 3dfolio: recording requires a writable cloud diagram.
          disabled={isLoading || isRecording || !gistId || cloudRole === "viewer"}
          onClick={recordVersion}
        >
          {t("record_version")}
        </Button>
      </div>

      {/* 3dfolio: versions exist only for cloud diagrams. */}
      {!gistId && <div className="my-3">{MESSAGES.versionsNeedCloud}</div>}
      {/* 3dfolio: explain the disabled Record version button to viewers. */}
      {gistId && cloudRole === "viewer" && (
        <div className="my-3">{MESSAGES.viewerCannotRecord}</div>
      )}
      {gistId && !versions.length && !isLoading && (
        <div className="my-3">{t("no_saved_versions")}</div>
      )}
      {gistId && (
        <div className="my-2 overflow-y-auto">
          <Steps direction="vertical" type="basic" current={currentStep}>
            {versions.map((r) => (
              <Steps.Step
                key={r.version}
                onClick={() => loadVersion(r.version)}
                className="group hover-1 first:!pt-2"
                title={
                  <div className="flex justify-between items-center w-full">
                    <Tag>{r.version.substring(0, 7)}</Tag>
                    {database === DB.GENERIC ? (
                      <Tooltip content={t("migration_not_supported_generic")}>
                        <Button
                          size="small"
                          theme="borderless"
                          className="!text-xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedVersion(r.version);
                          }}
                          disabled={database === DB.GENERIC}
                        >
                          {t("generate_migration")}
                        </Button>
                      </Tooltip>
                    ) : (
                      <Button
                        size="small"
                        theme="borderless"
                        className="!text-xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedVersion(r.version);
                        }}
                        disabled={database === DB.GENERIC}
                      >
                        {t("generate_migration")}
                      </Button>
                    )}
                  </div>
                }
                description={`${t("committed_at")} ${DateTime.fromISO(
                  r.committed_at,
                )
                  .setLocale(i18n.language)
                  .toLocaleString(DateTime.DATETIME_MED)}`}
                icon={
                  r.version === loadingVersion ? (
                    <Spin size="small" />
                  ) : (
                    <i className="text-sm fa-solid fa-asterisk ms-1" />
                  )
                }
              />
            ))}
          </Steps>
        </div>
      )}
      {isLoading && !isRecording && (
        <div className="text-blue-500 text-center my-3">
          <Spin size="middle" />
          <div>{t("loading")}</div>
        </div>
      )}
      {hasMore && !isLoading && (
        <div className="text-center">
          <Button onClick={() => getRevisions(cursor)}>{t("load_more")}</Button>
        </div>
      )}

      <Migration
        gistId={gistId}
        selectedVersion={selectedVersion}
        versionToCompareTo={versionToCompareTo || ""}
        setSelectedVersion={setSelectedVersion}
      />
    </div>
  );
}
