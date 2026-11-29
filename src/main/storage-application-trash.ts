import os from 'node:os'
import path from 'node:path'
import {mkdir,mkdtemp,rmdir} from 'node:fs/promises'
import {lstat} from './physical-fs'
import {isAllowedApplicationTrashTarget} from './application-trash'
import {command,shellQuote} from './startup/common'
import {translate} from '../shared/localization'
import type {AppLanguage} from '../shared/app-settings'

// Move the bundle as one physical directory. Do not enumerate its private contents,
// follow links, copy across volumes, overwrite Trash entries or change permissions.
export const applicationMoveProgram=String.raw`
BEGIN { @INC=grep {m{^/System/Library/Perl/}} @INC; }
use strict; use warnings; use Fcntl qw(:mode); use Errno qw(EACCES EPERM);
my ($parent,$name,$parentStamp,$rootStamp,$destinationParent,$destinationName,$destinationStamp,$uid)=@ARGV;
sub stamp {my @s=@_;return join(':',@s[0,1,2,4,5]);}
sub failed {my $code=0+$!;die(($code==EACCES||$code==EPERM)?"DiskCollieApplicationMovePermission\n":"DiskCollieApplicationMoveFailed\n");}
die "DiskCollieApplicationMoveChanged\n" unless $name=~/\.app\z/i && $name!~m{/} && $destinationName eq $name;
opendir(my $sourceDir,$parent) or failed();
die "DiskCollieApplicationMoveChanged\n" unless stamp(stat($sourceDir)) eq $parentStamp;
chdir($sourceDir) or failed();
my @root=lstat($name);
die "DiskCollieApplicationMoveChanged\n" unless @root && stamp(@root) eq $rootStamp && S_ISDIR($root[2]) && !S_ISLNK($root[2]);
opendir(my $destinationDir,$destinationParent) or failed();
my @dest=stat($destinationDir);
die "DiskCollieApplicationMoveChanged\n" unless stamp(@dest) eq $destinationStamp && $dest[4]==$uid && ($dest[2]&0777)==0700;
die "DiskCollieApplicationMoveVolume\n" unless $root[0]==$dest[0];
my $sourceName="".$name;my $targetName="".$destinationName;
my $result=syscall(488,fileno($sourceDir),$sourceName,fileno($destinationDir),$targetName,4);
failed() if $result!=0;
print "DiskCollieApplicationMoved\n";
`
const elevation=String.raw`on run argv
do shell script (item 1 of argv) with administrator privileges with prompt (item 2 of argv)
end run`
const stamp=(stat:Awaited<ReturnType<typeof lstat>>):string=>[stat.dev,stat.ino,stat.mode,stat.uid,stat.gid].join(':')
const detail=(error:unknown):string=>(error as {stderr?:string})?.stderr||String(error)
const cancelled=(error:unknown):boolean=>/cancel|取消|\(-128\)|NSUserCancelled|\b3072\b/i.test(detail(error))
async function present(target:string):Promise<boolean>{try{await lstat(target);return true}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return false;throw error}}
async function nonLinkedAncestors(target:string):Promise<void>{for(let current=target;;current=path.dirname(current)){if((await lstat(current)).isSymbolicLink())throw new Error('storage.applicationTrashChanged');if(current===path.dirname(current))return}}
function moveError(error:unknown):Error {
  return new Error(cancelled(error)?'storage.applicationTrashCancelled':/DiskCollieApplicationMoveChanged/.test(detail(error))?'storage.applicationTrashChanged':/DiskCollieApplicationMoveVolume/.test(detail(error))?'storage.applicationTrashUnavailable':'storage.applicationTrashMoveFailed')
}

/** Only a main-owned, registered application selection may authorize this fallback. */
export async function trashRegisteredApplication(target:string,validate:()=>Promise<void>,language:AppLanguage,options:{trash:(target:string)=>Promise<void>;home?:string;run?:typeof command;uid?:number}):Promise<void>{
  await validate()
  try{await options.trash(target);if(!await present(target))return}catch(error){
    if(!await present(target))return
    if(cancelled(error))throw new Error('storage.applicationTrashCancelled')
  }
  const home=options.home||os.homedir(),uid=options.uid??process.getuid!(),run=options.run||command
  if(!isAllowedApplicationTrashTarget(target,home))throw new Error('storage.applicationTrashUnavailable')
  await validate();await nonLinkedAncestors(path.dirname(target))
  const original=await lstat(target)
  if(!original.isDirectory()||original.isSymbolicLink())throw new Error('storage.applicationTrashChanged')
  const trash=path.join(home,'.Trash')
  await mkdir(trash,{mode:0o700}).catch(error=>{if(error.code!=='EEXIST')throw error})
  await nonLinkedAncestors(trash)
  const trashStat=await lstat(trash)
  if(!trashStat.isDirectory()||trashStat.uid!==uid||(trashStat.mode&0o022)!==0)throw new Error('storage.applicationTrashUnavailable')
  const name=Array.from(path.basename(target).replace(/[\p{Cc}\p{Cf}]/gu,' ').trim()).slice(0,64).join('')
  const reserved=await mkdtemp(path.join(trash,'DiskCollie-'+name+'-')),destination=path.join(reserved,path.basename(target))
  try{
    const parent=await lstat(path.dirname(target)),dest=await lstat(reserved)
    if(original.dev!==dest.dev)throw new Error('storage.applicationTrashUnavailable')
    const args=['-e',applicationMoveProgram,path.dirname(target),path.basename(target),stamp(parent),stamp(original),reserved,path.basename(target),stamp(dest),String(uid)]
    await validate()
    try{await run('/usr/bin/perl',args,30000)}catch(error){
      if(!await present(target)){
        const moved=await lstat(destination)
        if(moved.dev===original.dev&&moved.ino===original.ino)return
      }
      if(!/DiskCollieApplicationMovePermission/.test(detail(error)))throw moveError(error)
      await validate()
      const script='/usr/bin/env -i PATH=/usr/bin:/bin:/usr/sbin:/sbin LC_ALL=C '+['/usr/bin/perl',...args].map(shellQuote).join(' ')
      try{await run('/usr/bin/osascript',['-e',elevation,script,translate(language,'storage.applicationTrashAuthorization',{name})],120000)}catch(problem){throw moveError(problem)}
    }
    let moved:Awaited<ReturnType<typeof lstat>>
    try{moved=await lstat(destination)}catch{throw new Error('storage.applicationTrashVerificationFailed')}
    if(await present(target)||moved.dev!==original.dev||moved.ino!==original.ino)throw new Error('storage.applicationTrashVerificationFailed')
  }finally{await rmdir(reserved).catch(()=>undefined)}
}
