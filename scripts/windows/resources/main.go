// Run from the module root with the host GOOS, even for a cross-build.
package main

import (
	"argus.local/desktop/internal/product"

	"bytes"
	"debug/pe"
	"flag"
	"fmt"
	"log"
	"os"

	"github.com/tc-hib/winres"
	"github.com/tc-hib/winres/version"
)

func check(err error) {
	if err != nil {
		log.Fatal(err)
	}
}

func main() {
	target := flag.String("arch", "amd64", "Windows target: amd64 or arm64")
	verify := flag.String("verify", "", "read and verify resources in the given executable")
	printVersion := flag.Bool("print-version", false, "print the verified executable's product version")
	flag.Parse()
	arch := winres.Arch(*target)
	if arch != winres.ArchAMD64 && arch != winres.ArchARM64 {
		log.Fatal("expected amd64 or arm64")
	}
	manifest, err := os.ReadFile("scripts/windows/app.manifest")
	check(err)
	icon, err := os.ReadFile("scripts/windows/Argus.ico")
	check(err)
	group, err := winres.LoadICO(bytes.NewReader(icon))
	check(err)
	if *verify != "" {
		file, err := os.Open(*verify)
		check(err)
		defer file.Close()
		image, err := pe.NewFile(file)
		check(err)
		expected := map[winres.Arch]uint16{
			winres.ArchAMD64: pe.IMAGE_FILE_MACHINE_AMD64,
			winres.ArchARM64: pe.IMAGE_FILE_MACHINE_ARM64,
		}
		hdr, ok := image.OptionalHeader.(*pe.OptionalHeader64)
		if !ok || image.Machine != expected[arch] || hdr.Subsystem != pe.IMAGE_SUBSYSTEM_WINDOWS_GUI {
			log.Fatalf("expected Windows GUI executable for %s", arch)
		}
		res, err := winres.LoadFromEXE(file)
		check(err)
		if !bytes.Equal(res.Get(winres.RT_MANIFEST, winres.ID(1), winres.LCIDDefault), manifest) {
			log.Fatal("embedded manifest differs from scripts/windows/app.manifest")
		}
		embedded, err := res.GetIcon(winres.ID(1))
		check(err)
		var want, got bytes.Buffer
		check(group.SaveICO(&want))
		check(embedded.SaveICO(&got))
		if !bytes.Equal(want.Bytes(), got.Bytes()) {
			log.Fatal("embedded icon differs from scripts/windows/Argus.ico")
		}
		if *printVersion {
			info, err := version.FromBytes(res.Get(winres.RT_VERSION, winres.ID(1), version.LangDefault))
			check(err)
			fmt.Println(info.Table().GetMainTranslation()[version.ProductVersion])
			return
		}
		fmt.Println("Architecture, GUI subsystem, manifest and icon verified")
		return
	}

	var res winres.ResourceSet
	check(res.SetIcon(winres.ID(1), group))
	check(res.Set(winres.RT_MANIFEST, winres.ID(1), winres.LCIDDefault, manifest))
	var v version.Info
	v.Flags.Prerelease = true
	check(v.Set(version.LangDefault, version.ProductName, "Argus"))
	check(v.Set(version.LangDefault, version.FileDescription, "Argus"))
	check(v.Set(version.LangDefault, version.FileVersion, product.Version))
	check(v.Set(version.LangDefault, version.ProductVersion, product.Version))
	check(v.Set(version.LangDefault, version.OriginalFilename, "Argus.exe"))
	res.SetVersionInfo(v)
	var object bytes.Buffer
	check(res.WriteObject(&object, arch))
	out := fmt.Sprintf("argus_windows_%s.syso", arch)
	check(os.WriteFile(out, object.Bytes(), 0o644))
	fmt.Println("Generated", out)
}
