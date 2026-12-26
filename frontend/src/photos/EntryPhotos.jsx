import GuideEntryEditor, { PhotoDetails } from '../editing/GuideEntryEditor.jsx';
import PhotoGallery from './PhotoGallery.jsx';
import { Fragment } from 'react';
import { linkTo } from '../navigation/GuideNavigation.jsx';
export default function EntryPhotos({ page, gallery, editable, saveEntry }) {
  const { crag, sector, climb, selectionPath } = page;
  const detailEntry = climb ?? sector ?? crag;
  const canEdit = Boolean(saveEntry);
  const entryEditor =
    canEdit && detailEntry ? (
      <GuideEntryEditor key={selectionPath} entry={detailEntry} crag={crag} onSave={saveEntry} />
    ) : null;

  const inherited = new Set(gallery.slice(editable.length).map((photo) => photo.src));
  const sources =
    canEdit && inherited.size
      ? detailEntry.sectors.filter((group) => group.photos?.some((photo) => inherited.has(photo.src)))
      : [];
  return (
    <>
      <PhotoGallery
        key={selectionPath + canEdit}
        name={detailEntry.name}
        editor={entryEditor}
        photos={gallery}
      />
      {sources.length > 0 && (
        <small>
          Edit shared photos on{' '}
          {sources.map((group, i) => (
            <Fragment key={group.id}>
              {i > 0 && ', '}
              <a href={linkTo(crag.id, group.id)}>{group.name}</a>
            </Fragment>
          ))}
          .
        </small>
      )}
      {canEdit && <PhotoDetails key={selectionPath} entry={detailEntry} save={saveEntry} />}
    </>
  );
}
