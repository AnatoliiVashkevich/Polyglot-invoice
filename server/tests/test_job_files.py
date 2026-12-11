"""📎 The photos and PDFs added to a task (owner, 2026-12-10): kept in the task's own folder, only for its owner, and
removed with the task. Private: nothing here goes on the estimate or the invoice."""
import main
from tests.test_api import ME, OTHER, api, client_as, fake, new_entry  # noqa: F401  (pytest fixtures)

JPEG = bytes.fromhex("ffd8ff") + b"fake-jpeg"
PDF = b"%PDF-1.4 fake"


def add(api, entry_id, name, data, mime):
    return api.post(f"/api/entries/{entry_id}/files", files={"file": (name, data, mime)})


def test_a_photo_and_a_pdf_are_kept_with_the_task(api):
    e = new_entry(api)
    r = add(api, e["id"], "IMG_1234.jpg", JPEG, "image/jpeg")
    assert r.status_code == 200, r.text
    photo = r.json()
    assert (photo["kind"], photo["title"], photo["size"]) == ("photo", "IMG_1234.jpg", len(JPEG))
    pdf = add(api, e["id"], "Заказ 4417.pdf", PDF, "application/pdf").json()
    assert (pdf["kind"], pdf["title"]) == ("pdf", "Заказ 4417.pdf")   # the file's own name, in any language
    listed = api.get(f"/api/entries/{e['id']}/files").json()
    assert sorted(f["name"] for f in listed) == sorted([photo["name"], pdf["name"]])
    got = api.get(f"/api/entries/{e['id']}/files/{pdf['name']}")
    assert got.status_code == 200 and got.content == PDF and got.headers["content-type"] == "application/pdf"


def test_what_the_file_really_is_counts_not_its_label(api):
    e = new_entry(api)
    pdf = add(api, e["id"], "scan", PDF, "application/octet-stream").json()   # no extension, a vague label
    assert (pdf["kind"], pdf["title"]) == ("pdf", "scan.pdf")
    r = add(api, e["id"], "photo.jpg", b"hello", "image/jpeg")   # called a photo, but it is not one
    assert r.status_code == 415 and r.json()["detail"] == "Please choose a photo or a PDF."


def test_only_photos_and_pdfs_not_empty_not_too_big(api, monkeypatch):
    e = new_entry(api)
    assert add(api, e["id"], "notes.txt", b"hello", "text/plain").status_code == 415
    assert add(api, e["id"], "empty.jpg", b"", "image/jpeg").status_code == 400
    heic = b"\x00\x00\x00\x18ftypheic" + b"x" * 20
    assert "HEIC" in add(api, e["id"], "IMG.heic", heic, "image/heic").json()["detail"]
    monkeypatch.setattr(main, "MAX_JOB_FILE_BYTES", 20)
    assert add(api, e["id"], "big.pdf", PDF + b"x" * 20, "application/pdf").status_code == 413
    assert api.get(f"/api/entries/{e['id']}/files").json() == []


def test_a_task_has_a_limit_of_files(api, monkeypatch):
    e = new_entry(api)
    monkeypatch.setattr(main, "MAX_JOB_FILES", 2)
    assert add(api, e["id"], "1.jpg", JPEG, "image/jpeg").status_code == 200
    assert add(api, e["id"], "2.jpg", JPEG, "image/jpeg").status_code == 200
    assert add(api, e["id"], "3.jpg", JPEG, "image/jpeg").status_code == 409


def test_a_file_is_removed_and_a_strange_name_is_refused(api):
    e = new_entry(api)
    f = add(api, e["id"], "IMG.jpg", JPEG, "image/jpeg").json()
    assert api.delete(f"/api/entries/{e['id']}/files/{f['name']}").status_code == 204
    assert api.get(f"/api/entries/{e['id']}/files").json() == []
    assert api.get(f"/api/entries/{e['id']}/files/{f['name']}").status_code == 404   # gone
    for bad in ("x.jpg", "..%2Fsecret.jpg", "20261210120000000-abcd-x.exe"):
        assert api.get(f"/api/entries/{e['id']}/files/{bad}").status_code == 404
        assert api.delete(f"/api/entries/{e['id']}/files/{bad}").status_code == 404


def test_another_user_cant_see_open_add_or_remove_them(api, fake):
    e = new_entry(api)
    f = add(api, e["id"], "IMG.jpg", JPEG, "image/jpeg").json()
    other = client_as(OTHER)
    assert other.get(f"/api/entries/{e['id']}/files").status_code == 404
    assert other.get(f"/api/entries/{e['id']}/files/{f['name']}").status_code == 404
    assert other.delete(f"/api/entries/{e['id']}/files/{f['name']}").status_code == 404
    assert add(other, e["id"], "mine.jpg", JPEG, "image/jpeg").status_code == 404
    mine = client_as(ME)
    assert len(mine.get(f"/api/entries/{e['id']}/files").json()) == 1
    assert all(p.startswith(f"{ME}/{e['id']}/") for p in fake.job_files)


def test_deleting_the_task_removes_its_files(api, fake):
    e = new_entry(api)
    other_task = new_entry(api)
    add(api, e["id"], "IMG.jpg", JPEG, "image/jpeg")
    add(api, e["id"], "order.pdf", PDF, "application/pdf")
    kept = add(api, other_task["id"], "IMG.jpg", JPEG, "image/jpeg").json()
    assert api.delete(f"/api/entries/{e['id']}").status_code == 204
    assert list(fake.job_files) == [f"{ME}/{other_task['id']}/{kept['name']}"]   # the other task keeps its photo


def test_a_task_is_deleted_even_when_the_storage_fails(api, fake, monkeypatch):
    e = new_entry(api)

    def broken(owner, folder):
        raise RuntimeError("storage is down")

    monkeypatch.setattr(fake, "list_job_files", broken)
    assert api.delete(f"/api/entries/{e['id']}").status_code == 204
    assert api.get(f"/api/entries/{e['id']}").status_code == 404
