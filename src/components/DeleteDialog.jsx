import { Show } from "solid-js";

/**
 * @param {{ open: boolean, folder?: boolean, busy: boolean, onCancel: () => void, onConfirm: () => void }} props
 */
export function DeleteDialog(props) {
  return (
    <Show when={props.open}>
      <div class="modal-scrim">
        <div class="modal delete-dialog" role="alertdialog" aria-modal="true" aria-label={props.folder ? "Delete folder" : "Delete message"}>
          <h2 class="modal-title">{props.folder ? "delete this folder?" : "delete this message?"}</h2>
          <p class="delete-description">
            {props.folder
              ? "The folder and every markdown file inside it will be permanently deleted."
              : "This markdown file will be permanently deleted."}
          </p>
          <div class="modal-actions">
            <button class="btn btn-ghost" type="button" onClick={props.onCancel} disabled={props.busy}>
              Cancel
            </button>
            <button class="btn btn-danger" type="button" onClick={props.onConfirm} disabled={props.busy}>
              {props.busy ? "Deleting..." : props.folder ? "Delete folder" : "Delete message"}
            </button>
          </div>
        </div>
      </div>
    </Show>
  );
}
