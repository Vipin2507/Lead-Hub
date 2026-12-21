import type { Prisma } from "@/generated/prisma/client";
import type { LiveUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import {
  columnStateSchema,
  parseFilterDocument,
  type ColumnState,
  type FilterDocument,
} from "@/lib/schemas/filter";
import type { SavedViewWriteInput } from "@/lib/schemas/list";

export class SavedViewError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export type PublicSavedView = {
  id: string;
  name: string;
  filterJson: FilterDocument;
  columnState: ColumnState;
  createdAt: string;
  updatedAt: string;
};

function toPublic(row: {
  id: string;
  name: string;
  filterJson: Prisma.JsonValue;
  columnState: Prisma.JsonValue;
  createdAt: Date;
  updatedAt: Date;
}): PublicSavedView {
  return {
    id: row.id,
    name: row.name,
    filterJson: parseFilterDocument(JSON.stringify(row.filterJson)),
    columnState: columnStateSchema.parse(row.columnState),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listSavedViews(user: LiveUser) {
  const rows = await getDb().savedView.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
  });
  return rows.map(toPublic);
}

export async function createSavedView(user: LiveUser, input: SavedViewWriteInput) {
  const row = await getDb().savedView.create({
    data: {
      userId: user.id,
      name: input.name,
      filterJson: input.filterJson,
      columnState: input.columnState,
    },
  });
  return toPublic(row);
}

export async function updateSavedView(user: LiveUser, id: string, input: SavedViewWriteInput) {
  const current = await getDb().savedView.findFirst({ where: { id, userId: user.id } });
  if (!current) {
    throw new SavedViewError("not_found", "That view does not exist.", 404);
  }
  const row = await getDb().savedView.update({
    where: { id },
    data: {
      name: input.name,
      filterJson: input.filterJson,
      columnState: input.columnState,
    },
  });
  return toPublic(row);
}

export async function deleteSavedView(user: LiveUser, id: string) {
  const current = await getDb().savedView.findFirst({ where: { id, userId: user.id } });
  if (!current) {
    throw new SavedViewError("not_found", "That view does not exist.", 404);
  }
  await getDb().savedView.delete({ where: { id } });
  return { id };
}
