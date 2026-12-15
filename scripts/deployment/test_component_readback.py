import io
import json
import tarfile
import tempfile
import unittest
from pathlib import Path

import component_readback as c


class ReadbackTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.dir = Path(temp.name).resolve()
        self.web = self.dir / "web"
        self.web.mkdir()
        (self.web / "index.html").write_bytes(b"<html></html>")
        (self.web / "app.js").write_bytes(b"synthetic")
        self.archive = self.dir / "image.tar.gz"
        self.rev = "a" * 40
        self.layers = ["sha256:" + "b"*64, "sha256:" + "c"*64]
        self.config = {"os": "linux", "architecture": "arm64",
                       "rootfs": {"type": "layers", "diff_ids": self.layers},
                       "config": {"User": "node", "WorkingDir": "/app",
                                  "Cmd": ["node", "dist/entrypoints/identity-preview.js"],
                                  "Entrypoint": ["docker-entrypoint.sh"]}}
        self.m = {"sourceCommit": self.rev}
        self.write_archive()

    def write_archive(self, oci=False, extra=None, index_tag=None, index_size_delta=0):
        raw = json.dumps(self.config).encode()
        cid = c.sha(raw)
        layer_data = [b"synthetic layer one", b"synthetic layer two"]
        paths = ["blobs/sha256/" + c.sha(x) for x in layer_data] if oci else [
            "layer-one/layer.tar", "layer-two/layer.tar"]
        cfg = "blobs/sha256/" + cid if oci else cid + ".json"
        files = {cfg: raw, **dict(zip(paths, layer_data))}
        files["manifest.json"] = json.dumps([{"Config": cfg, "Layers": paths,
            "RepoTags": ["mudra-preview:" + self.rev]}]).encode()
        image_id = "sha256:" + cid
        if oci:
            manifest = json.dumps({"schemaVersion": 2,
                "config": {"digest": image_id, "size": len(raw)},
                "layers": [{"digest": "sha256:" + c.sha(x), "size": len(x)}
                           for x in layer_data]}).encode()
            image_id = "sha256:" + c.sha(manifest)
            files["blobs/sha256/" + image_id[7:]] = manifest
            if index_tag is not None:
                files["index.json"] = json.dumps({"schemaVersion": 2, "manifests": [{
                    "digest": image_id, "mediaType": "application/vnd.oci.image.manifest.v1+json",
                    "size": len(manifest) + index_size_delta,
                    "annotations": {"io.containerd.image.name": "docker.io/library/" + index_tag},
                }]}).encode()
        with tarfile.open(self.archive, "w:gz") as tar:
            for name, data in files.items():
                member = tarfile.TarInfo(name)
                member.size = len(data)
                tar.addfile(member, io.BytesIO(data))
            if extra:
                member = tarfile.TarInfo(extra)
                member.size = 1
                tar.addfile(member, io.BytesIO(b"x"))
        self.m.update(archiveSha256=c.sha(self.archive.read_bytes()),
                      archiveImageId="sha256:" + cid if index_tag is not None else image_id)
        self.inspect = {"Id": image_id, "Os": "linux", "Architecture": "arm64",
                        "RootFS": {"Type": "layers", "Layers": list(self.layers)},
                        "Config": dict(self.config["config"])}

    def verify(self):
        config, layers, ids = c.read_archive(self.archive, self.m, self.inspect["Id"])
        c.verify_inspect(config, layers, ids, self.inspect)

    def test_classic_config_identity(self):
        self.verify()

    def test_oci_manifest_identity(self):
        self.write_archive(oci=True)
        self.verify()

    def test_oci_loaded_config_identity(self):
        self.write_archive(oci=True)
        self.inspect["Id"] = "sha256:" + c.sha(json.dumps(self.config).encode())
        self.verify()

    def test_oci_loaded_tagged_manifest_with_ci_config_identity(self):
        self.write_archive(oci=True, index_tag="mudra-preview:" + self.rev)
        self.verify()

    def test_refuse_wrong_oci_index_tag(self):
        self.write_archive(oci=True, index_tag="mudra-preview:wrong")
        with self.assertRaisesRegex(ValueError, "OCI_INDEX_TAG_BINDING"):
            self.verify()

    def test_refuse_wrong_oci_index_manifest_size(self):
        self.write_archive(oci=True, index_tag="mudra-preview:" + self.rev, index_size_delta=1)
        with self.assertRaisesRegex(ValueError, "OCI_INDEX_MANIFEST_SIZE"):
            self.verify()

    def test_refuse_unrelated_image(self):
        self.inspect["Id"] = "sha256:" + "f"*64
        with self.assertRaisesRegex(ValueError, "LOADED_IMAGE_ID"):
            self.verify()

    def test_refuse_layer_order_change(self):
        self.inspect["RootFS"]["Layers"].reverse()
        with self.assertRaisesRegex(ValueError, "LOADED_LAYER_ORDER"):
            self.verify()

    def test_refuse_wrong_platform(self):
        self.config["architecture"] = "amd64"
        self.write_archive()
        with self.assertRaisesRegex(ValueError, "IMAGE_PLATFORM"):
            self.verify()

    def test_refuse_root_user(self):
        self.config["config"]["User"] = "root"
        self.write_archive()
        with self.assertRaisesRegex(ValueError, "PREVIEW_RUNTIME_CONFIG"):
            self.verify()

    def test_refuse_changed_archive(self):
        self.m["archiveSha256"] = "f"*64
        with self.assertRaisesRegex(ValueError, "ARCHIVE_DIGEST"):
            self.verify()

    def test_refuse_unsafe_archive_path(self):
        self.write_archive(extra="../escape")
        with self.assertRaisesRegex(ValueError, "ARCHIVE_PATH"):
            self.verify()

    def test_refuse_duplicate_archive_path(self):
        self.write_archive(extra="manifest.json")
        with self.assertRaisesRegex(ValueError, "ARCHIVE_ENTRIES"):
            self.verify()

    def test_frontend_digest(self):
        expected = c.sha(("".join(c.sha((self.web / name).read_bytes()) +
            "  ./" + name + "\n" for name in ["app.js", "index.html"])).encode())
        self.assertEqual(c.frontend_digest(self.web), (expected, 2))

    def test_frontend_changes_digest(self):
        initial, _ = c.frontend_digest(self.web)
        (self.web / "app.js").write_bytes(b"changed")
        self.assertNotEqual(initial, c.frontend_digest(self.web)[0])

    def test_frontend_refuse_symlink(self):
        (self.web / "link").symlink_to(self.web / "app.js")
        with self.assertRaisesRegex(ValueError, "FRONTEND_FILE_TYPE"):
            c.frontend_digest(self.web)

    def test_frontend_refuse_directory_symlink(self):
        (self.web / "link").symlink_to(self.dir, target_is_directory=True)
        with self.assertRaisesRegex(ValueError, "FRONTEND_DIRECTORY_TYPE"):
            c.frontend_digest(self.web)

    def test_frontend_refuse_missing_index(self):
        (self.web / "index.html").unlink()
        with self.assertRaisesRegex(ValueError, "FRONTEND_REQUIRED_FILES"):
            c.frontend_digest(self.web)


if __name__ == "__main__":
    unittest.main()
