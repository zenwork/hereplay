import Foundation
import Vision

let image = FileHandle.standardInput.readDataToEndOfFile()
let request = VNDetectBarcodesRequest()
request.symbologies = [.qr]
try VNImageRequestHandler(data: image).perform([request])
if let invitation = request.results?.compactMap(\.payloadStringValue).first(where: {
    $0.hasPrefix("hereplay:1:") && $0.utf8.count <= 2048
}) {
    print(invitation)
}
