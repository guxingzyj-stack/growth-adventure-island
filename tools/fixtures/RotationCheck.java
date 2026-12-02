import com.kids.quizgate.QuestionRotation;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
public class RotationCheck {
 public static void main(String[] args)throws Exception{
  List<String> out=new ArrayList<>();for(String line:Files.readAllLines(Paths.get(args[0]),StandardCharsets.UTF_8)){String[] p=line.split("\t",-1);String[] opts=new String[p.length-5];for(int n=5;n<p.length;n++)opts[n-5]=decode(p[n]);out.add(p[0]+"\t"+QuestionRotation.key(p[1],decode(p[2]),opts)+"\t"+QuestionRotation.family(p[1],decode(p[2]),decode(p[3]),decode(p[4])));}Files.write(Paths.get(args[1]),out,StandardCharsets.UTF_8);
  long now=20*QuestionRotation.DAY;List<QuestionRotation.Item> items=new ArrayList<>();items.add(new QuestionRotation.Item("recent","same",1,0,1,now,2));items.add(new QuestionRotation.Item("alias","same",0,0,0,0,2));items.add(new QuestionRotation.Item("new","fresh",0,0,0,0,2));items.add(new QuestionRotation.Item("due","old",2,0,2,now-3*QuestionRotation.DAY,2));
  List<QuestionRotation.Item> chosen=QuestionRotation.select(items,items,3,now,2,false);if(chosen.size()!=2||!chosen.get(0).id.equals("new")||!chosen.get(1).id.equals("due"))throw new AssertionError("Fresh/spacing/content identity");
  if(!QuestionRotation.select(items,items,1,now,2,true).get(0).id.equals("due"))throw new AssertionError("Explicit review");
  if(!QuestionRotation.select(items.subList(0,2),items,3,now,2,false).isEmpty())throw new AssertionError("No recent fallback");
  Map<String,List<String[]>> cases=new LinkedHashMap<>();for(String line:Files.readAllLines(Paths.get(args[2]),StandardCharsets.UTF_8)){String[] p=line.split("\t",-1);cases.computeIfAbsent(p[0],k->new ArrayList<>()).add(p);}
  List<String> selected=new ArrayList<>();for(Map.Entry<String,List<String[]>> e:cases.entrySet()){List<QuestionRotation.Item> candidates=new ArrayList<>(),history=new ArrayList<>();String[] first=e.getValue().get(0);for(String[] p:e.getValue()){QuestionRotation.Item i=new QuestionRotation.Item(p[5],p[6],p[7],Integer.parseInt(p[8]),Integer.parseInt(p[9]),Integer.parseInt(p[10]),Long.parseLong(p[11]),Double.parseDouble(p[12]));history.add(i);if(p[13].equals("1"))candidates.add(i);}List<QuestionRotation.Item> result=QuestionRotation.select(candidates,history,Integer.parseInt(first[2]),Long.parseLong(first[3]),Double.parseDouble(first[4]),Boolean.parseBoolean(first[1]));selected.add(e.getKey()+"\t"+String.join(",",result.stream().map(i->i.id).toArray(String[]::new)));}Files.write(Paths.get(args[3]),selected,StandardCharsets.UTF_8);
 }
 private static String decode(String s){return new String(Base64.getDecoder().decode(s),StandardCharsets.UTF_8);}
}
