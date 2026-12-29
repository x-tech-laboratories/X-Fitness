// The Photos page: progress photos by day, each with its pose and a note, added from a file or the phone's camera, and
// two days compared side by side pose by pose.

// ── Imports ──────────────────────────────────────────────────────────────────

import { useEffect, useRef, useState } from "react";
import { today } from "@x-tech-laboratories/x-app/dates";
import { describe_error } from "@x-tech-laboratories/x-app/web/errors";
import { shrink_picture } from "@x-tech-laboratories/x-app/web/pictures";
import { Segmented, Select } from "@x-tech-laboratories/x-app/web/react/controls";
import { open_dialog } from "@x-tech-laboratories/x-app/web/react/dialog";
import { Toolbar } from "@x-tech-laboratories/x-app/web/react/layout";
import { SpecDialog, type FormSpec } from "@x-tech-laboratories/x-app/web/react/spec_form";
import { MediaGrid, MediaTile } from "@x-tech-laboratories/x-app/web/react/media";
import { MenuButton } from "@x-tech-laboratories/x-app/web/react/menu_button";
import { use_pref } from "@x-tech-laboratories/x-app/web/react/prefs";
import { Empty, Loaded } from "@x-tech-laboratories/x-app/web/react/states";
import { toast } from "@x-tech-laboratories/x-app/web/react/toasts";
import { HistoryButton, open_item_history } from "@x-tech-laboratories/x-app/app/web/item_history";
import { confirm_delete } from "@x-tech-laboratories/x-app/web/react/row_actions";

import { photo_poses, pose_label, type PhotoPose, type PhotoSummary } from "../../shared/body/photos.ts";
import { calls, succeeds, use_data } from "../api.ts";
import { store_picture, use_picture_src } from "@x-tech-laboratories/x-app/app/web/pictures";

// ── Pictures ─────────────────────────────────────────────────────────────────

// A photo kept sharp enough to see detail on a large screen, and its small copy for the gallery.
const full_side = 2000;
const thumbnail_side = 400;

interface Taken {
  picture: string;
  thumbnail: string;
}

async function take_picture(file: File): Promise<Taken> {
  const [raw_picture, raw_thumbnail] = await Promise.all([
    shrink_picture(file, { largest_side: full_side, quality: 0.85 }),
    shrink_picture(file, { largest_side: thumbnail_side, quality: 0.8 }),
  ]);
  const [picture, thumbnail] = await Promise.all([store_picture(raw_picture), store_picture(raw_thumbnail)]);
  return { picture, thumbnail };
}

const photo_link = (id: string) => `#/body/photos/${encodeURIComponent(id)}`;

const photo_name = (photo: { date: string; pose: PhotoPose }) => `${pose_label(photo.pose)} photo on ${photo.date}`;

// The first of front, side and back not yet taken on the day, so a series of photos fills the poses in turn.
function next_pose(photos: PhotoSummary[], date: string): PhotoPose {
  const taken = new Set(photos.filter((photo) => photo.date === date).map((photo) => photo.pose));
  return photo_poses.find((pose) => pose.key !== "" && !taken.has(pose.key))?.key ?? "";
}

// ── Dialog ───────────────────────────────────────────────────────────────────

interface Draft {
  date: string;
  pose: PhotoPose;
  comment: string;
}

interface PhotoDialogProps {
  // The photo being changed, or null for a new one.
  id: string | null;
  // A new photo's pictures and where it starts.
  taken?: Taken;
  start?: Draft;
  on_close: () => void;
}

function PhotoPreview({ value, alt }: { value: string | undefined; alt: string }) {
  const src = use_picture_src(value);
  return src ? <img className="body-photo-whole" src={src} alt={alt} /> : <p className="muted">{"Loading…"}</p>;
}

function photo_spec(picture: string | undefined): FormSpec<Draft> {
  return {
    sections: [
      {
        heading: null,
        fields: [
          {
            kind: "custom",
            draw: (draft) => <PhotoPreview value={picture} alt={photo_name(draft)} />,
          },
          { kind: "date", key: "date", label: "Day" },
          { kind: "choice", key: "pose", label: "Pose", options: photo_poses.map((pose): [PhotoPose, string] => [pose.key, pose.label]) },
          { kind: "notes", key: "comment", label: "Note", rows: 2 },
        ],
      },
    ],
  };
}

function PhotoDialog({ id, taken, start, on_close }: PhotoDialogProps) {
  const stored = use_data((api) => (id ? api.get_body_photo(id) : Promise.resolve(null)), [id]);
  const photo = stored.data;
  const initial = start ?? (photo ? { date: photo.date, pose: photo.pose, comment: photo.comment } : null);
  const picture = taken?.picture ?? photo?.picture;
  if (!initial) return null;

  async function save(draft: Draft): Promise<void> {
    if (await succeeds(() => calls().save_body_photo({ id: id ?? undefined, ...draft, ...taken }))) on_close();
  }

  function remove(): void {
    if (!id || !photo) return;
    confirm_delete(`Delete the ${photo_name(photo).toLowerCase()}?`, "Its history keeps it, so it can be brought back.", async () => {
      if (await succeeds(() => calls().delete_body_photo(id))) on_close();
    });
  }

  return (
    <SpecDialog
      title={id ? "Progress photo" : "Add photo"}
      subtitle={photo ? photo_name(photo) : undefined}
      wide
      actions={id && photo && <HistoryButton kind="body_photo" item_id={id} name={photo_name(photo)} />}
      buttons={
        id && photo && (
          <button type="button" className="danger" onClick={remove}>
            {"Delete"}
          </button>
        )
      }
      spec={photo_spec(picture)}
      initial={initial}
      can_save={(draft) => Boolean(draft.date)}
      on_save={save}
      on_cancel={on_close}
    />
  );
}

function open_photo(id: string): void {
  open_dialog((close) => <PhotoDialog id={id} on_close={close} />);
}

function remove_photo(photo: PhotoSummary): void {
  confirm_delete(`Delete the ${photo_name(photo).toLowerCase()}?`, "Its history keeps it, so it can be brought back.", () => succeeds(() => calls().delete_body_photo(photo.id)));
}

// ── Gallery ──────────────────────────────────────────────────────────────────

function PhotoTile({ photo }: { photo: PhotoSummary }) {
  const image = use_picture_src(photo.thumbnail);
  return (
    <MediaTile
      title={pose_label(photo.pose)}
      href={photo_link(photo.id)}
      image={image}
      on_open={() => open_photo(photo.id)}
      lines={[photo.comment && <span className="muted">{photo.comment}</span>]}
      actions={
        <MenuButton
          label={`Actions for the ${photo_name(photo).toLowerCase()}`}
          items={[
            { label: "Open", run: () => open_photo(photo.id) },
            { label: "History", run: () => open_item_history("body_photo", photo.id, photo_name(photo)) },
            { label: "Delete", run: () => remove_photo(photo), danger: true, separator_before: true },
          ]}
        />
      }
    />
  );
}

// The photos newest day first, each day's under its date.
function Gallery({ photos }: { photos: PhotoSummary[] }) {
  const days = [...new Set(photos.map((photo) => photo.date))];
  return (
    <div className="stack body-photos">
      {days.map((date) => (
        <section key={date} className="stack" aria-label={date}>
          <h3>{date}</h3>
          <MediaGrid label={`Photos on ${date}`}>
            {photos
              .filter((photo) => photo.date === date)
              .map((photo) => (
                <PhotoTile key={photo.id} photo={photo} />
              ))}
          </MediaGrid>
        </section>
      ))}
    </div>
  );
}

// ── Compare ──────────────────────────────────────────────────────────────────

// One day's photo in a pose at its whole size, or a line saying there is none.
function ComparedPhoto({ photo, date }: { photo: PhotoSummary | undefined; date: string }) {
  const whole = use_data((api) => (photo ? api.get_body_photo(photo.id) : Promise.resolve(null)), [photo?.id]);
  const src = use_picture_src(whole.data?.picture ?? photo?.thumbnail);
  return (
    <figure className="body-photo-compared">
      {photo ? (
        <img className="body-photo-whole" src={src} alt={photo_name(photo)} />
      ) : (
        <p className="muted">{"No photo in this pose."}</p>
      )}
      <figcaption className="muted small">{photo?.comment ? `${date}: ${photo.comment}` : date}</figcaption>
    </figure>
  );
}

// Two days side by side, pose by pose, the first and the latest day to begin with.
function Compare({ photos }: { photos: PhotoSummary[] }) {
  const days = [...new Set(photos.map((photo) => photo.date))].sort();
  const [picked, set_picked] = useState<[string, string] | null>(null);
  const before = picked && days.includes(picked[0]) ? picked[0] : days[0]!;
  const after = picked && days.includes(picked[1]) ? picked[1] : days.at(-1)!;
  const options = days.map((date): [string, string] => [date, date]);
  const of_day = (date: string) => photos.filter((photo) => photo.date === date);
  const poses = photo_poses.filter((pose) => [...of_day(before), ...of_day(after)].some((photo) => photo.pose === pose.key));

  if (days.length < 2) return <Empty title="One day of photos." hint="Add photos on another day to compare the two." />;

  return (
    <div className="stack">
      <Toolbar>
        <Select label="Before" options={options} value={before} on_change={(date) => set_picked([date, after])} />
        <Select label="After" options={options} value={after} on_change={(date) => set_picked([before, date])} />
      </Toolbar>
      {poses.map((pose) => (
        <section key={pose.key} className="stack" aria-label={pose.label}>
          <h3>{pose.label}</h3>
          <div className="body-photos-compare">
            <ComparedPhoto date={before} photo={of_day(before).find((photo) => photo.pose === pose.key)} />
            <ComparedPhoto date={after} photo={of_day(after).find((photo) => photo.pose === pose.key)} />
          </div>
        </section>
      ))}
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

type Layout = "gallery" | "compare";

const layouts: { value: Layout; label: string }[] = [
  { value: "gallery", label: "Gallery" },
  { value: "compare", label: "Compare" },
];

function is_layout(value: unknown): value is Layout {
  return layouts.some((layout) => layout.value === value);
}

// A photo's id after the tab in the route, such as from a tile opened in a new tab, opens it.
export function PhotosTab({ open_id }: { open_id?: string }) {
  const photos = use_data((api) => api.list_body_photos());
  const [layout, set_layout] = use_pref<Layout>("x-fitness-body-photo-layout", "gallery", is_layout);
  const [busy, set_busy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open_id) open_photo(open_id);
  }, [open_id]);

  async function add(file: File | undefined): Promise<void> {
    if (picker.current) picker.current.value = "";
    if (!file) return;
    set_busy(true);
    try {
      const taken = await take_picture(file);
      const date = today();
      const start = { date, pose: next_pose(photos.data ?? [], date), comment: "" };
      open_dialog((close) => <PhotoDialog id={null} taken={taken} start={start} on_close={close} />);
    } catch (failure) {
      toast(`Could not use that picture: ${describe_error(failure)}`, { tone: "bad" });
    } finally {
      set_busy(false);
    }
  }

  return (
    <div className="stack">
      <Toolbar>
        <Segmented label="Show" choices={layouts} value={layout} on_change={set_layout} />
        <input ref={picker} type="file" accept="image/*" hidden aria-label="Photo file" onChange={(event) => void add(event.currentTarget.files?.[0])} />
        <button type="button" className="accent solid" disabled={busy} onClick={() => picker.current?.click()}>
          {busy ? "Reading the photo…" : "Add photo"}
        </button>
      </Toolbar>
      <Loaded resource={photos}>
        {(loaded) =>
          loaded.length === 0 ? (
            <Empty title="No progress photos." hint="Add one with the Add photo button; on a phone it can come straight from the camera." />
          ) : layout === "compare" ? (
            <Compare photos={loaded} />
          ) : (
            <Gallery photos={loaded} />
          )
        }
      </Loaded>
    </div>
  );
}
