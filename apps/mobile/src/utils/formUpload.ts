import { Platform } from "react-native"

export async function appendImageToFormData(
  form: FormData,
  fieldName: string,
  uri: string,
  fileName = `upload-${Date.now()}.jpg`,
  mimeType = "image/jpeg",
) {
  if (Platform.OS === "web") {
    const resp = await fetch(uri)
    const blob = await resp.blob()
    const resolvedType = blob.type || mimeType
    const file = new File([blob], fileName, { type: resolvedType })
    form.append(fieldName, file)
    return
  }
  form.append(fieldName, {
    uri,
    name: fileName,
    type: mimeType,
  } as unknown as Blob)
}
