import com.kids.quizgate.LegacyCourseScript;
import java.nio.file.Files;
import java.nio.file.Paths;

public final class LegacyCourseScriptCheck {
    public static void main(String[] args) throws Exception {
        byte[] source = Files.readAllBytes(Paths.get(args[0]));
        byte[] adapted = LegacyCourseScript.adapt(source);
        if (adapted == null) throw new AssertionError("Known public script should be adapted");
        Files.write(Paths.get(args[1]), adapted);
        if (LegacyCourseScript.adapt(null) != null) throw new AssertionError("Null input");
        if (LegacyCourseScript.adapt(new byte[]{1,2,3}) != null) throw new AssertionError("Unknown source");
        source[0] ^= 1;
        if (LegacyCourseScript.adapt(source) != null) throw new AssertionError("Changed upstream source must not be altered");
    }
}
