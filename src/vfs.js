const MOUNT_POINT = "/klee";

const S_IFMT = 0o170000;
const S_IFDIR = 0o040000;
const S_IFREG = 0o100000;

const ERRNO = {
    EPERM: 63,
    ENOENT: 44,
    EIO: 29,
    EEXIST: 20,
    ENOTDIR: 54,
    EISDIR: 31,
    EINVAL: 28,
    ENOTEMPTY: 55
};

export function mountVFS(FS, vfs) {
    function errnoFor(error) {
        if (Number.isInteger(error?.errno)) {
            return error.errno;
        }

        if (Number.isInteger(error?.u)) {
            return error.u;
        }

        const message = String(error?.message ?? error).toLowerCase();

        if (message.includes("no such file") ||
            message.includes("not found")) {
            return ERRNO.ENOENT;
        }

        if (message.includes("file exists") ||
            message.includes("already exists")) {
            return ERRNO.EEXIST;
        }

        if (message.includes("not a directory")) {
            return ERRNO.ENOTDIR;
        }

        if (message.includes("is a directory") ||
            message.includes("not a regular file")) {
            return ERRNO.EISDIR;
        }

        if (message.includes("not empty")) {
            return ERRNO.ENOTEMPTY;
        }

        if (message.includes("invalid path")) {
            return ERRNO.EINVAL;
        }

        if (message.includes("cannot delete") ||
            message.includes("cannot rename")) {
            return ERRNO.EPERM;
        }

        return ERRNO.EIO;
    }

    function withErrno(operation) {
        try {
            return operation();
        } catch (error) {
            if (error instanceof FS.ErrnoError) {
                throw error;
            }

            throw new FS.ErrnoError(errnoFor(error));
        }
    }

    function nodePath(node) {
        const parts = [];

        while (node !== root) {
            parts.unshift(node.name);
            node = node.parent;
        }

        return vfs.normalize(parts.join("/") || ".");
    }

    function getStat(path) {
        return withErrno(() => vfs.stat(path));
    }

    function modeFor(stat) {
        const type = stat.type === "directory" ? S_IFDIR : S_IFREG;
        return type | (stat.mode & 0o7777);
    }

    function timestampFor(timestamp) {
        return new Date(Number(timestamp / 1_000_000n));
    }

    function makeNode(parent, name, mode) {
        const node = FS.createNode(parent, name, mode, 0);

        if ((mode & S_IFMT) === S_IFDIR) {
            node.contents = Object.create(null);
            node.node_ops = directoryNodeOps;
            node.stream_ops = directoryStreamOps;
        } else {
            node.node_ops = fileNodeOps;
            node.stream_ops = fileStreamOps;
        }

        if (parent) {
            parent.contents[name] = node;
        }

        return node;
    }

    function lookup(parent, name) {
        return withErrno(() => {
            const path = vfs.normalize(`${nodePath(parent)}/${name}`);
            const stat = vfs.stat(path);

            return makeNode(parent, name, modeFor(stat));
        });
    }

    function resizeFile(path, size) {
        const current = vfs.readFile(path);
        const resized = new Uint8Array(size);

        resized.set(current.subarray(0, size));
        vfs.writeFile(path, resized);
    }

    function listDirectory(node) {
        const path = nodePath(node);

        return withErrno(() => [
            ".",
            "..",
            ...vfs.getDirectoryNames(path).map(name => vfs.basename(name)),
            ...vfs.getFilenames(path).map(name => vfs.basename(name))
        ]);
    }

    function getattr(node) {
        const stat = getStat(nodePath(node));
        const size = stat.size;

        return {
            dev: 1,
            ino: node.id,
            mode: modeFor(stat),
            nlink: stat.nlink,
            uid: stat.uid,
            gid: stat.gid,
            rdev: 0,
            size,
            atime: timestampFor(stat.atime),
            mtime: timestampFor(stat.mtime),
            ctime: timestampFor(stat.ctime),
            blksize: 4096,
            blocks: Math.ceil(size / 4096)
        };
    }

    function setattr(node, attributes) {
        const path = nodePath(node);

        withErrno(() => {
            const entry = vfs.getEntry(path);

            if (attributes.size !== undefined) {
                if (entry.type !== "file") {
                    throw new Error(`Is a directory: ${path}`);
                }

                resizeFile(path, attributes.size);
            }

            if (attributes.mode !== undefined) {
                entry.mode = attributes.mode & 0o7777;
            }

            for (const key of ["atime", "mtime", "ctime"]) {
                if (attributes[key] !== undefined) {
                    const timestamp = attributes[key] instanceof Date
                        ? attributes[key].getTime()
                        : attributes[key];

                    entry[key] =
                        BigInt(Math.trunc(timestamp)) * 1_000_000n;
                }
            }
        });

        node.mode = modeFor(getStat(path));
    }

    const directoryNodeOps = {
        getattr,
        setattr,

        lookup(parent, name) {
            return lookup(parent, name);
        },

        mknod(parent, name, mode) {
            const path = vfs.normalize(`${nodePath(parent)}/${name}`);

            withErrno(() => {
                if ((mode & S_IFMT) === S_IFDIR) {
                    vfs.mkdir(path, mode & 0o7777);
                } else {
                    vfs.writeFile(path, new Uint8Array(), mode & 0o7777);
                }
            });

            return makeNode(parent, name, mode);
        },

        rename(node, newParent, newName) {
            const oldPath = nodePath(node);
            const newPath =
                vfs.normalize(`${nodePath(newParent)}/${newName}`);

            withErrno(() => {
                if (vfs.exists(newPath)) {
                    const destination = vfs.stat(newPath);

                    if (destination.type === "file") {
                        vfs.deleteFile(newPath);
                    } else {
                        vfs.deleteDirectory(newPath);
                    }
                }

                vfs.rename(oldPath, newPath);
            });

            delete node.parent.contents[node.name];

            node.name = newName;
            node.parent = newParent;

            newParent.contents[newName] = node;
        },

        unlink(parent, name) {
            const path = vfs.normalize(`${nodePath(parent)}/${name}`);

            withErrno(() => vfs.deleteFile(path));

            delete parent.contents[name];
        },

        rmdir(parent, name) {
            const path = vfs.normalize(`${nodePath(parent)}/${name}`);

            withErrno(() => vfs.deleteDirectory(path));

            delete parent.contents[name];
        },

        readdir(node) {
            return listDirectory(node);
        }
    };

    const fileNodeOps = {
        getattr,
        setattr
    };

    const directoryStreamOps = {
        llseek(stream, offset, whence) {
            if (whence === 1) {
                offset += stream.position;
            }

            if (offset < 0) {
                throw new FS.ErrnoError(ERRNO.EINVAL);
            }

            return offset;
        }
    };

    const fileStreamOps = {
        llseek(stream, offset, whence) {
            if (whence === 1) {
                offset += stream.position;
            } else if (whence === 2) {
                offset += getStat(nodePath(stream.node)).size;
            }

            if (offset < 0) {
                throw new FS.ErrnoError(ERRNO.EINVAL);
            }

            return offset;
        },

        read(stream, buffer, offset, length, position) {
            const contents = withErrno(
                () => vfs.readFile(nodePath(stream.node))
            );

            if (position >= contents.length) {
                return 0;
            }

            const count = Math.min(length, contents.length - position);

            buffer.set(
                contents.subarray(position, position + count),
                offset
            );

            return count;
        },

        write(stream, buffer, offset, length, position) {
            if (length === 0) {
                return 0;
            }

            const path = nodePath(stream.node);

            withErrno(() => {
                const current = vfs.readFile(path);
                const end = position + length;
                const updated = new Uint8Array(
                    Math.max(current.length, end)
                );

                updated.set(current);
                updated.set(
                    buffer.subarray(offset, offset + length),
                    position
                );

                vfs.writeFile(path, updated);
            });

            return length;
        },

        allocate(stream, offset, length) {
            const path = nodePath(stream.node);
            const size = Math.max(
                getStat(path).size,
                offset + length
            );

            withErrno(() => resizeFile(path, size));
        }
    };

    let root;

    const filesystem = {
        mount(mount) {
            root = FS.createNode(null, "/", S_IFDIR | 0o777, 0);
            root.contents = Object.create(null);
            root.node_ops = directoryNodeOps;
            root.stream_ops = directoryStreamOps;

            return root;
        }
    };

    withErrno(() => {
        try {
            FS.mkdir(MOUNT_POINT);
        } catch (error) {
            if (errnoFor(error) !== ERRNO.EEXIST) {
                throw error;
            }
        }

        FS.mount(filesystem, {}, MOUNT_POINT);
        FS.chdir(MOUNT_POINT);
    });
}