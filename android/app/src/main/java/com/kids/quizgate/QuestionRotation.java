package com.kids.quizgate;
import java.text.Normalizer;
import java.util.*;

/** Deterministic offline rotation. Keep identity and policy in sync with tv-core.js. */
public final class QuestionRotation {
    public static final long DAY=86400000L, FAMILY_GAP=30*60000L;
    public static class Item {
        public String id,key,family; public int seen,right,wrong; public long last;
        public double difficulty;
        public Item(String id,String key,int seen,int right,int wrong,long last,double difficulty){this(id,key,key,seen,right,wrong,last,difficulty);}
        public Item(String id,String key,String family,int seen,int right,int wrong,long last,double difficulty){this.id=id;this.key=key;this.family=family;this.seen=seen;this.right=right;this.wrong=wrong;this.last=last;this.difficulty=difficulty;}
    }
    private static String clean(String s){return Normalizer.normalize(s==null?"":s,Normalizer.Form.NFKC).replaceAll("\\s+","").toLowerCase(Locale.ROOT);}
    public static String key(String type,String stem,String[] options){
        String s=clean(stem);String[] opts=Arrays.stream(options).map(QuestionRotation::clean).sorted().toArray(String[]::new);
        String text=type+"|"+s+(s.matches("^[0-9].*[+＋×*÷/=<>－-].*")?"":"|"+String.join("\u001f",opts));int a=0x811c9dc5,b=0;
        for(int i=0;i<text.length();i++){a=(a^text.charAt(i))*16777619;b=b*31+text.charAt(i);}return String.format(Locale.ROOT,"%08x:%08x",a,b);
    }
    /** Same wording with numbers/common names replaced; this is not semantic AI deduplication. */
    public static String family(String type,String stem,String scope,String explicit){
        if(explicit!=null&&!explicit.isEmpty())return explicit;
        String template=clean(stem).replaceAll("[0-9]+(?:\\.[0-9]+)?","#").replaceAll("小[明红丽华刚军芳强航]","某同学");
        return key("family",type+"|"+scope+"|"+template,new String[0]);
    }
    public static int tier(Item i,long now,boolean review){
        if(i.seen==0)return review?2:0;
        long age=i.last==0?Long.MAX_VALUE:Math.max(0,now-i.last);
        if(age<DAY)return 4;
        boolean weak=i.wrong>0&&i.right/(double)Math.max(1,i.seen)<0.8;
        if(review)return weak?0:1;
        if(weak)return 1;
        return age>=(i.right>=2?7:3)*DAY?2:3;
    }
    public static List<Item> select(List<Item> candidates,List<Item> history,int count,long now,double target,boolean review){
        Map<String,Item> stats=new HashMap<>();Map<String,Long> lastFamily=new HashMap<>();
        for(Item i:history){
            if(i.seen>0&&i.last>0)lastFamily.merge(i.family,i.last,Math::max);
            Item s=stats.get(i.key);if(s==null)stats.put(i.key,new Item(i.id,i.key,i.family,Math.max(i.seen,i.right+i.wrong),i.right,i.wrong,i.last,i.difficulty));
            else{s.seen=Math.max(s.seen,i.seen);s.right=Math.max(s.right,i.right);s.wrong=Math.max(s.wrong,i.wrong);s.seen=Math.max(s.seen,s.right+s.wrong);s.last=Math.max(s.last,i.last);}
        }
        Map<String,Item> unique=new LinkedHashMap<>();for(Item i:candidates){Item s=stats.get(i.key);Item copy=new Item(i.id,i.key,i.family,s==null?i.seen:Math.max(s.seen,i.seen),s==null?i.right:Math.max(s.right,i.right),s==null?i.wrong:Math.max(s.wrong,i.wrong),s==null?i.last:Math.max(s.last,i.last),i.difficulty);unique.putIfAbsent(copy.key,copy);}
        List<Item> items=new ArrayList<>(unique.values());
        items.removeIf(i->tier(i,now,review)>2||(lastFamily.containsKey(i.family)&&Math.max(0,now-lastFamily.get(i.family))<FAMILY_GAP));
        items.sort(Comparator.comparingInt((Item i)->tier(i,now,review)).thenComparingLong(i->i.seen>0?i.last:0L).thenComparingDouble(i->Math.abs(i.difficulty-target)).thenComparing(i->i.id));
        List<Item> selected=new ArrayList<>();Set<String> families=new HashSet<>();
        for(Item item:items){if(selected.size()>=Math.max(0,count))break;if(families.add(item.family))selected.add(item);}
        return selected;
    }
}
