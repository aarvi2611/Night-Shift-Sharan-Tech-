import {posix as path} from 'node:path'

function* links(line){
  if(line.includes('`')||line.startsWith('    '))return
  const regex=/(?<!!)\[[^\[\]]{1,300}\]\(([\w./-]+(?:#[\w-]+)?)\)/g
  for(const match of line.matchAll(regex)){
    const link=match[1]
    if(!link.startsWith('/')&&!link.endsWith('/')){
      yield {link,start:match.index+match[0].length-link.length-1}
    }
  }
}
function candidate(file,link,files){
  const [name,fragment]=link.split('#')
  const dir=path.dirname(file)
  const linkPath=path.join(dir,name)
  if(linkPath.startsWith('../')||linkPath==='..'||files.includes(linkPath)||!path.extname(name))return
  const matchingFiles=files.filter(f=>path.basename(f)===path.basename(name))
  if(matchingFiles.length!==1||!/^([\w./-]+)$/.test(matchingFiles[0]))return null
  return path.relative(dir,matchingFiles[0])+(fragment?'#'+fragment:'')
}
export function scan(file,text,files){
  const result=[]
  let fence=''
  for(const [index,line] of text.split('\n').entries()){
    const marker=/^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    if(marker){
      if(!fence)fence=marker
      else if(marker.startsWith(fence)&&line.trim()===marker)fence=''
      continue
    }
    if(fence)continue
    for(const {link} of links(line)){
      const newPath=candidate(file,link,files)
      if(newPath!==undefined)result.push({line:index+1,oldPath:link,newPath})
    }
  }
  return result
}
export function repair(text,issue){
  if(!issue.newPath)return text
  const lines=text.split('\n')
  const i=issue.line-1
  const line=lines[i]
  const matches=[...links(line)].filter(m=>m.link===issue.oldPath)
  if(matches.length!==1)return text
  const {start}=matches[0]
  lines[i]=line.slice(0,start)+issue.newPath+line.slice(start+issue.oldPath.length)
  return lines.join('\n')
}
