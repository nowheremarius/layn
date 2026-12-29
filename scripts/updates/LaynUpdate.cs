using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Threading;
using System.Windows.Forms;

// Runs from a private temporary directory after the gallery has approved closing.
internal static class LaynUpdate {
    static string Env(string key) { return Environment.GetEnvironmentVariable("LAYN_" + key); }
    static readonly string work = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string target = Env("TARGET");
    static readonly string root = Path.GetDirectoryName(target);
    static readonly bool portable = Env("MODE") == "portable";
    static readonly bool ru = Env("LANG") == "ru";
    static readonly List<Action> undo = new List<Action>();
    static string Hash(string path) {
        using (var file = File.OpenRead(path))
        using (var sha = SHA256.Create())
            return BitConverter.ToString(sha.ComputeHash(file)).Replace("-", "").ToLowerInvariant();
    }
    static void Retry(Action change) {
        for (int i = 0;; ++i) {
            try { change(); return; }
            catch (IOException) { if (i >= 80) throw; }
            catch (UnauthorizedAccessException) { if (i >= 80) throw; }
            Thread.Sleep(150);
        }
    }
    static void Replace(string from, string dest, string backup) {
        if (File.Exists(dest) && Hash(from) == Hash(dest)) return;
        Directory.CreateDirectory(Path.GetDirectoryName(dest));
        Directory.CreateDirectory(Path.GetDirectoryName(backup));
        if (File.Exists(dest)) {
            Retry(delegate { File.Replace(from, dest, backup); });
            undo.Add(delegate { Retry(delegate { File.Replace(backup, dest, null); }); });
        } else {
            File.Move(from, dest);
            undo.Add(delegate { File.Delete(dest); });
        }
    }
    static Process Launch(bool updated) {
        var info = new ProcessStartInfo(target);
        info.WorkingDirectory = root;
        info.UseShellExecute = false;
        foreach (var k in new[]{"PORTABLE_EXECUTABLE_FILE","PORTABLE_EXECUTABLE_DIR","PORTABLE_EXECUTABLE_APP_FILENAME","LAYN_MODE","LAYN_TARGET","LAYN_LANG","LAYN_HASH","LAYN_PARENT","LAYN_PROFILE"})
            info.EnvironmentVariables.Remove(k);
        info.Arguments = "--user-data-dir=\"" + Env("PROFILE") + "\"";
        if (updated) info.EnvironmentVariables["LAYN_RECEIPT"] = Path.GetFileName(work.TrimEnd(Path.DirectorySeparatorChar));
        return Process.Start(info);
    }
    static void Apply(string staging) {
        string payload = Path.Combine(work, "payload");
        if (Hash(payload) != Env("HASH")) throw new InvalidDataException();
        string next = Path.Combine(staging, "next");
        string old = Path.Combine(staging, "old");
        Directory.CreateDirectory(next);
        if (portable) {
            string file = Path.Combine(next, "portable.exe");
            File.Copy(payload, file);
            if (Hash(file) != Env("HASH")) throw new InvalidDataException();
            Replace(file, target, Path.Combine(old, "portable.exe"));
        } else {
            ZipFile.ExtractToDirectory(payload, next);
            if (!File.Exists(Path.Combine(next, "Layn.exe")) || !File.Exists(Path.Combine(next, "resources", "app.asar")))
                throw new InvalidDataException();
            foreach (string file in Directory.GetFiles(next, "*", SearchOption.AllDirectories)) {
                string name = file.Substring(next.Length+1);
                string dest = Path.Combine(root,name);
                for (string p = dest; p != root; p = Path.GetDirectoryName(p))
                    if ((Directory.Exists(p) || File.Exists(p)) && (File.GetAttributes(p) & FileAttributes.ReparsePoint) != 0)
                        throw new IOException("Unexpected link");
                Replace(file,dest,Path.Combine(old,name));
            }
        }
    }
    [STAThread] static int Main() {
        string staging = Path.Combine(root, ".layn-" + Guid.NewGuid().ToString("N"));
        bool keep = false;
        try {
            Process parent = null;
            try { parent = Process.GetProcessById(int.Parse(Env("PARENT"))); } catch (ArgumentException) {}
            if (parent != null && !parent.WaitForExit(90000)) return 2;
            Apply(staging);
            using (Process child = Launch(true)) {
                for (int i=0; i<600; ++i) {
                    if (File.Exists(Path.Combine(work,"ready"))) return 0;
                    if (child.HasExited) throw new IOException("Startup failed");
                    Thread.Sleep(200);
                }
                // A slow but live app might be editing a document. Never terminate it.
                keep = true;
                return 3;
            }
        } catch (Exception ex) {
            try {
                for (int i=undo.Count-1; i>=0; --i) undo[i]();
                Launch(false);
            } catch { keep=true; }
            MessageBox.Show((ru ? "Не удалось обновить Layn. " : "Layn could not update. ") +
                (keep ? staging : ex.Message), "Layn", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return 1;
        } finally {
            if (!keep && Directory.Exists(staging)) try { Directory.Delete(staging,true); } catch {}
            try { File.Delete(Path.Combine(work,"payload")); } catch {}
        }
    }
}

